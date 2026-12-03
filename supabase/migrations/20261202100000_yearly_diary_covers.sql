-- 해마다 일기장에 표지를 놓는다.
-- 1) get_diary_year: 완독한 책과 읽은 책 줄에 coverUrl을 더한다(다른 값과 순서는 그대로).
-- 2) get_diary_shelf: 프로필의 해 목록에 쓸 해별 권수·문장 수·표지 몇 장.
-- 본인 것만 돌려준다(다른 사람을 가리키는 인자가 없다). 키를 더하고 함수를 더할 뿐이라 옛 코드가 돌아가는 동안 먼저 적용해도 안전하다.
begin;

-- 한 해의 연표. 20261202090000의 함수에 책 표지(coverUrl)만 더한다. 나머지는 그대로다.
create or replace function public.get_diary_year(p_year integer)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_finished jsonb;
  v_reading jsonb;
  v_finished_ids uuid[];
  v_sentences integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  -- 완독 책: 놓이는 날이 p_year인 책. 놓이는 날이 없으면 싣지 않는다.
  with fin as (
    select ub.id as user_book_id, ub.book_id, b.title, b.author, b.cover_url, ub.created_at,
      (ub.finished_at at time zone 'Asia/Seoul')::date as finished_on,
      coalesce(
        (ub.finished_at at time zone 'Asia/Seoul')::date,
        (select max(e.date) from public.entries e where e.user_book_id = ub.id)
      ) as placed_on
    from public.user_books ub
    join public.books b on b.id = ub.book_id
    where ub.user_id = v_user and ub.is_finished is true
  ),
  fin_year as (
    select * from fin f where f.placed_on is not null and extract(year from f.placed_on)::int = p_year
  )
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'userBookId', f.user_book_id,
      'bookId', f.book_id,
      'title', f.title,
      'author', f.author,
      'coverUrl', f.cover_url,
      'finishedOn', to_char(f.finished_on, 'YYYY-MM-DD'),
      'month', extract(month from f.placed_on)::int,
      'sentence', (
        select e.quote from public.entries e
        where e.id = (
          select r.entry_id from public.book_sentence_resolve(v_user, array[f.user_book_id], false) r
          where r.user_book_id = f.user_book_id
        )
      ),
      'closing', case when c.user_book_id is null then null else left(btrim(c.body), 300) end,
      'closingMore', coalesce(char_length(btrim(c.body)) > 300, false)
    ) order by f.placed_on, f.created_at, f.user_book_id), '[]'::jsonb),
    coalesce(array_agg(f.user_book_id), '{}')
  into v_finished, v_finished_ids
  from fin_year f
  left join public.book_closings c on c.user_book_id = f.user_book_id;

  -- 읽은 책: p_year에 기록이 있고 위 완독 책이 아닌 책.
  select coalesce(jsonb_agg(jsonb_build_object(
      'userBookId', r.user_book_id,
      'bookId', r.book_id,
      'title', r.title,
      'coverUrl', r.cover_url,
      'sentenceCount', r.sentence_count
    ) order by r.last_date, r.user_book_id), '[]'::jsonb)
  into v_reading
  from (
    select ub.id as user_book_id, ub.book_id, b.title, b.cover_url,
      max(e.date) as last_date,
      count(*) filter (where e.quote ~ '[^[:space:]]')::int as sentence_count
    from public.user_books ub
    join public.books b on b.id = ub.book_id
    join public.entries e on e.user_book_id = ub.id
    where ub.user_id = v_user
      and extract(year from e.date)::int = p_year
      and ub.id <> all (v_finished_ids)
    group by ub.id, ub.book_id, b.title, b.cover_url
  ) r;

  select count(*)::int into v_sentences
  from public.entries e
  join public.user_books ub on ub.id = e.user_book_id
  where ub.user_id = v_user
    and extract(year from e.date)::int = p_year
    and e.quote ~ '[^[:space:]]';

  return jsonb_build_object(
    'year', p_year,
    'bookCount', jsonb_array_length(v_finished),
    'sentenceCount', v_sentences,
    'finished', v_finished,
    'reading', v_reading
  );
end;
$$;

-- 프로필의 해 목록. 내 기록이 있거나 완독한 해마다 한 줄, 큰 해부터.
-- bookCount는 그 해에 놓인 완독 책 수, sentenceCount는 그 해에 남긴 문장 수로 get_diary_year와 같은 규칙이다.
-- covers는 그 해에 놓인 완독 책 가운데 늦게 놓인 책부터 다섯 권까지의 제목과 표지다.
create function public.get_diary_shelf()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  return coalesce((
    with fin as (
      select ub.id as user_book_id, b.title, b.cover_url, ub.created_at,
        coalesce(
          (ub.finished_at at time zone 'Asia/Seoul')::date,
          (select max(e.date) from public.entries e where e.user_book_id = ub.id)
        ) as placed_on
      from public.user_books ub
      join public.books b on b.id = ub.book_id
      where ub.user_id = v_user and ub.is_finished is true
    ),
    fin_y as (
      select p.*, row_number() over (
          partition by p.yr order by p.placed_on desc, p.created_at desc, p.user_book_id desc
        ) as rn
      from (
        select f.*, extract(year from f.placed_on)::int as yr from fin f where f.placed_on is not null
      ) p
    ),
    sent as (
      select extract(year from e.date)::int as yr,
        count(*) filter (where e.quote ~ '[^[:space:]]')::int as n
      from public.entries e
      join public.user_books ub on ub.id = e.user_book_id
      where ub.user_id = v_user
      group by 1
    ),
    yrs as (
      select s.yr from sent s
      union
      select f.yr from fin_y f
    )
    select jsonb_agg(jsonb_build_object(
      'year', y.yr,
      'bookCount', (select count(*)::int from fin_y f where f.yr = y.yr),
      'sentenceCount', coalesce((select s.n from sent s where s.yr = y.yr), 0),
      'covers', coalesce((
        select jsonb_agg(jsonb_build_object('title', f.title, 'coverUrl', f.cover_url) order by f.rn)
        from fin_y f where f.yr = y.yr and f.rn <= 5
      ), '[]'::jsonb)
    ) order by y.yr desc)
    from yrs y
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.get_diary_shelf() from public, anon;
grant execute on function public.get_diary_shelf() to authenticated;

commit;
