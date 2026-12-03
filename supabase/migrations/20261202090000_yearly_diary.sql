-- 해마다 일기장: 내가 완독한 책과 읽은 책을 해별 연표로 보는 읽기 전용 RPC 둘.
-- 본인 것만 돌려준다(다른 사람을 가리키는 인자가 없다). 나만 보기 기록의 문장과 나만 보기 책 후기도 내 화면이라 그대로 담는다.
-- 완독한 책은 finished_at의 KST 날짜가 속한 해에 놓는다. finished_at이 빈 옛 완독 책은 마지막 기록 날짜의 해에 놓는다.
-- 새 함수만 더하므로 옛 코드가 돌아가는 동안 먼저 적용해도 안전하다.
begin;

-- 내 기록이 있거나 완독한 해, 큰 해부터. 예: [2026, 2025]. 하나도 없으면 [].
create function public.get_diary_years()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  return coalesce((
    select jsonb_agg(y.yr order by y.yr desc)
    from (
      select extract(year from e.date)::int as yr
      from public.entries e
      join public.user_books ub on ub.id = e.user_book_id
      where ub.user_id = v_user
      union
      select extract(year from (ub.finished_at at time zone 'Asia/Seoul')::date)::int
      from public.user_books ub
      where ub.user_id = v_user and ub.is_finished is true and ub.finished_at is not null
    ) y
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.get_diary_years() from public, anon;
grant execute on function public.get_diary_years() to authenticated;

-- 한 해의 연표. 완독한 책(finished)과 그 해에 기록을 남긴 나머지 책(reading)을 담는다.
create function public.get_diary_year(p_year integer)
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
    select ub.id as user_book_id, ub.book_id, b.title, b.author, ub.created_at,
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
      'sentenceCount', r.sentence_count
    ) order by r.last_date, r.user_book_id), '[]'::jsonb)
  into v_reading
  from (
    select ub.id as user_book_id, ub.book_id, b.title,
      max(e.date) as last_date,
      count(*) filter (where e.quote ~ '[^[:space:]]')::int as sentence_count
    from public.user_books ub
    join public.books b on b.id = ub.book_id
    join public.entries e on e.user_book_id = ub.id
    where ub.user_id = v_user
      and extract(year from e.date)::int = p_year
      and ub.id <> all (v_finished_ids)
    group by ub.id, ub.book_id, b.title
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
revoke all on function public.get_diary_year(integer) from public, anon;
grant execute on function public.get_diary_year(integer) to authenticated;

commit;
