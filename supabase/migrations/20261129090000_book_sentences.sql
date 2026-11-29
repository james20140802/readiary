-- 이 책의 문장: 책마다 문장 하나를 놓는다. 독자가 직접 고르거나, 고르지 않은 책은 자동 기준으로 채운다.
-- 순서는 [내가 고른 문장 → 자동 기준]이다. 친구에게는 같은 순서를 공개 기록 안에서 다시 따진다.
-- 후보는 그 책의 기록 중 문장(quote)이 있는 기록뿐이다. 완독 여부와 무관하다.
-- 자동 기준은 달마다 한 문장의 설정(monthly_sentence_settings.rule)을 그대로 쓴다.
-- 테이블은 본인 읽기만 열고, 쓰기와 친구의 읽기는 아래 RPC로만 한다.
-- 새 객체만 더하므로 옛 코드가 돌아가는 동안 먼저 적용해도 안전하다.
begin;

-- 책별 선택. 문장을 복사하지 않고 기록을 가리킨다. 책이나 기록이 지워지면 함께 사라진다.
-- 기록이 다른 책으로 옮겨지거나 문장이 지워진 선택은 지우지 않고 읽을 때 무시한다(되돌리면 다시 살아난다).
create table public.book_sentence_picks (
  user_book_id uuid primary key references public.user_books (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  entry_id uuid not null references public.entries (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index book_sentence_picks_entry_id_idx on public.book_sentence_picks (entry_id);
create index book_sentence_picks_user_id_idx on public.book_sentence_picks (user_id);

alter table public.book_sentence_picks enable row level security;

revoke all on public.book_sentence_picks from public, anon, authenticated;
grant select on public.book_sentence_picks to authenticated;
grant all on public.book_sentence_picks to service_role;

create policy "book_sentence_picks_select_own" on public.book_sentence_picks
  for select to authenticated
  using (user_id = (select auth.uid()));

-- 내부 함수: 한 사람의 책마다 문장 하나. p_user_book_ids가 null이면 그 사람의 모든 책이다. 후보가 있는 책만 돌려준다.
-- p_friend면 공개 기록만 후보이고, 친구가 읽을 수 있는 생각만 센다.
-- 자동 기준의 식(cfg·scored·auto)은 monthly_sentence_resolve(20261113090000)와 쌍둥이다.
-- 묶는 단위만 달에서 책으로 바꾸었으니, 한쪽의 점수·동점 순서를 바꾸면 다른 쪽도 함께 바꾼다.
-- 보는 사람이 누구인지는 확인하지 않는다. 확인은 공개 RPC의 몫이라 아무도 직접 부르지 못한다.
create function public.book_sentence_resolve(p_owner uuid, p_user_book_ids uuid[], p_friend boolean)
returns table (user_book_id uuid, entry_id uuid, source text)
language sql stable security definer set search_path = '' as $$
  with cfg as (
    select case
      when s.rule = 'reflections' and not public.monthly_sentence_reflections_on(p_owner) then 'recent'
      else coalesce(s.rule, 'likes')
    end as rule
    from (select 1) one
    left join public.monthly_sentence_settings s on s.user_id = p_owner
  ),
  cand as (
    select e.id, e.user_book_id as b, e.date, e.created_at
    from public.entries e
    join public.user_books ub on ub.id = e.user_book_id
    where ub.user_id = p_owner
      and (p_user_book_ids is null or e.user_book_id = any(p_user_book_ids))
      and e.quote ~ '[^[:space:]]'
      and (not p_friend or e.is_private is false)
  ),
  scored as (
    select c.*,
      case (select rule from cfg)
        when 'likes' then (
          select count(*) from public.likes l
          where l.entry_id = c.id and public.is_account_active(l.user_id))
        when 'reflections' then (
          select count(*) from public.entry_reflections r
          where r.entry_id = c.id and (not p_friend or not r.is_private))
        else 0
      end as score
    from cand c
  ),
  auto as (
    select distinct on (s.b) s.b, s.id
    from scored s
    order by s.b, s.score desc, s.date desc, s.created_at desc nulls last, s.id desc
  ),
  picked as (
    select p.user_book_id as b, c.id
    from public.book_sentence_picks p
    join cand c on c.id = p.entry_id and c.b = p.user_book_id
    where p.user_id = p_owner
  )
  select a.b,
    coalesce(p.id, a.id),
    case when p.id is not null then 'picked' else 'auto' end
  from auto a
  left join picked p on p.b = a.b;
$$;
revoke all on function public.book_sentence_resolve(uuid, uuid[], boolean) from public, anon, authenticated;

-- 책 한 권의 문장. 본인이면 내 화면, 친구면 친구 화면, 그 밖(남, 없는 책)에는 {"mode":"none"}이다.
-- 본인: entryId·source와, 고른 문장이 나만 보기일 때 친구에게 무엇이 보이는지(friendFallback: other | none).
-- 친구: entryId만. 비공개 기록에서 나온 값과 본인 전용 키는 없다.
create function public.get_book_sentence(p_user_book_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_viewer uuid := (select auth.uid());
  v_owner uuid;
  v_entry uuid;
  v_source text;
begin
  if v_viewer is null then raise exception 'Authentication required'; end if;

  select ub.user_id into v_owner from public.user_books ub where ub.id = p_user_book_id;
  if v_owner is null then return jsonb_build_object('mode', 'none'); end if;

  if v_owner is not distinct from v_viewer then
    select r.entry_id, r.source into v_entry, v_source
    from public.book_sentence_resolve(v_owner, array[p_user_book_id], false) r;

    return jsonb_build_object(
      'mode', 'own',
      'entryId', v_entry,
      'source', v_source,
      'friendFallback', case
        when v_source = 'picked' and (select e.is_private from public.entries e where e.id = v_entry) then
          case when exists (
            select 1 from public.entries e2
            where e2.user_book_id = p_user_book_id
              and e2.quote ~ '[^[:space:]]' and e2.is_private is false
          ) then 'other' else 'none' end
      end
    );
  end if;

  if not coalesce(public.is_friend_with(v_owner), false) then
    return jsonb_build_object('mode', 'none');
  end if;

  select r.entry_id into v_entry
  from public.book_sentence_resolve(v_owner, array[p_user_book_id], true) r;

  return jsonb_build_object('mode', 'friend', 'entryId', v_entry);
end;
$$;
revoke all on function public.get_book_sentence(uuid) from public, anon;
grant execute on function public.get_book_sentence(uuid) to authenticated;

-- 그 책의 문장을 고르거나(p_entry_id) 자동으로 되돌린다(null). 바뀐 뒤의 내 화면 모양을 돌려준다.
create function public.set_book_sentence(p_user_book_id uuid, p_entry_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  -- 유예 중인 계정은 옛 토큰이 남아 있어도 쓰지 못한다.
  perform public.assert_account_active();
  if v_user is null then raise exception 'Authentication required'; end if;

  if not exists (
    select 1 from public.user_books ub where ub.id = p_user_book_id and ub.user_id = v_user
  ) then
    raise exception 'invalid_book';
  end if;

  if p_entry_id is null then
    delete from public.book_sentence_picks p where p.user_book_id = p_user_book_id;
  else
    if not exists (
      select 1 from public.entries e
      where e.id = p_entry_id
        and e.user_book_id = p_user_book_id
        and e.quote ~ '[^[:space:]]'
    ) then
      raise exception 'invalid_entry';
    end if;

    insert into public.book_sentence_picks as p (user_book_id, user_id, entry_id)
    values (p_user_book_id, v_user, p_entry_id)
    on conflict (user_book_id) do update set entry_id = excluded.entry_id, created_at = now();
  end if;

  return public.get_book_sentence(p_user_book_id);
end;
$$;
revoke all on function public.set_book_sentence(uuid, uuid) from public, anon;
grant execute on function public.set_book_sentence(uuid, uuid) to authenticated;

commit;
