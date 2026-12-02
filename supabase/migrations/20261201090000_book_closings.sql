-- 덮으며: 완독한 책 한 권마다 남기는 글 한 편. 책마다 하나이고, 별점이나 평가 항목은 없다.
-- 기본은 친구에게 보인다(is_private=false). 나만 보기로 두면 친구 응답에는 글도 자리도 있다는 표시도 없다.
-- 즉 "나만 보기 글이 있는 책"과 "글이 없는 책"의 친구 응답은 글자 하나까지 같다.
-- 완독한 책에만 쓰고 고치고 지운다. 완독을 취소해도 글은 지우지 않는다(본인은 읽고, 친구에게는 가려진다).
-- 테이블은 본인 읽기만 열고, 쓰기와 친구의 읽기는 아래 RPC로만 한다.
-- 새 객체만 더하므로 옛 코드가 돌아가는 동안 먼저 적용해도 안전하다.
begin;

create table public.book_closings (
  user_book_id uuid primary key references public.user_books (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- btrim은 공백만 깎으므로 줄바꿈·탭뿐인 글은 [:space:] 검사로 따로 거른다(entry_reflections와 같은 식).
  body text not null check (char_length(btrim(body)) between 1 and 10000 and body !~ '^[[:space:]]*$'),
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index book_closings_user_id_idx on public.book_closings (user_id);

alter table public.book_closings enable row level security;

revoke all on public.book_closings from public, anon, authenticated;
grant select on public.book_closings to authenticated;
grant all on public.book_closings to service_role;

create policy "book_closings_select_own" on public.book_closings
  for select to authenticated
  using (user_id = (select auth.uid()));

-- 책 한 권의 덮으며. 본인이면 내 화면, 친구면 친구 화면, 그 밖(남, 없는 책)에는 {"mode":"none"}이다.
-- 본인: 완독 여부와 상관없이 글이 있으면 body·isPrivate·createdAt·updatedAt.
-- 친구: 책이 완독이고 글이 공개일 때만 body·createdAt. 그 밖의 모든 경우는 closing이 null로 같다.
create function public.get_book_closing(p_user_book_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_viewer uuid := (select auth.uid());
  v_owner uuid;
  v_finished boolean;
  v_closing public.book_closings;
begin
  if v_viewer is null then raise exception 'Authentication required'; end if;

  select ub.user_id, ub.is_finished is true into v_owner, v_finished
  from public.user_books ub where ub.id = p_user_book_id;
  if v_owner is null then return jsonb_build_object('mode', 'none'); end if;

  select c.* into v_closing from public.book_closings c where c.user_book_id = p_user_book_id;

  if v_owner is not distinct from v_viewer then
    return jsonb_build_object(
      'mode', 'own',
      'closing', case when v_closing.user_book_id is null then null else jsonb_build_object(
        'body', v_closing.body,
        'isPrivate', v_closing.is_private,
        'createdAt', v_closing.created_at,
        'updatedAt', v_closing.updated_at
      ) end
    );
  end if;

  if not coalesce(public.is_friend_with(v_owner), false) then
    return jsonb_build_object('mode', 'none');
  end if;

  return jsonb_build_object(
    'mode', 'friend',
    'closing', case when v_closing.user_book_id is not null and v_finished and not v_closing.is_private then
      jsonb_build_object('body', v_closing.body, 'createdAt', v_closing.created_at)
    end
  );
end;
$$;
revoke all on function public.get_book_closing(uuid) from public, anon;
grant execute on function public.get_book_closing(uuid) to authenticated;

-- 덮으며를 쓰거나 고친다. 고칠 때는 created_at을 두고 updated_at만 바꾼다. 바뀐 뒤의 내 화면 모양을 돌려준다.
-- p_known_updated_at은 화면이 열 때 본 글의 updated_at이다(글이 없다고 봤으면 null).
-- 지금 글과 다르면 다른 화면이 그새 쓰거나 고친 것이라 덮어쓰지 않고 stale_closing을 던진다.
create function public.save_book_closing(
  p_user_book_id uuid,
  p_body text,
  p_is_private boolean,
  p_known_updated_at timestamptz
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_finished boolean;
begin
  -- 유예 중인 계정은 옛 토큰이 남아 있어도 쓰지 못한다.
  perform public.assert_account_active();
  if v_user is null then raise exception 'Authentication required'; end if;

  -- 책 행을 잠근다. 글이 아직 없을 때는 잠글 글 행이 없으므로, 두 화면이 같은 순간 처음 남겨도
  -- 한쪽이 끝난 뒤에 다른 쪽이 아래 비교에 닿아 stale_closing을 받는다.
  select ub.is_finished is true into v_finished
  from public.user_books ub where ub.id = p_user_book_id and ub.user_id = v_user
  for update;
  if not found then raise exception 'invalid_book'; end if;
  if not v_finished then raise exception 'not_finished'; end if;

  -- btrim은 공백만 깎으므로 줄바꿈·탭뿐인 글은 [:space:] 검사로 따로 거른다.
  if p_body is null or char_length(btrim(p_body)) not between 1 and 10000 or p_body !~ '[^[:space:]]' then
    raise exception 'invalid_body';
  end if;

  -- 행을 잠그고 본다. 글이 없으면 null과 비교한다.
  if (select c.updated_at from public.book_closings c where c.user_book_id = p_user_book_id for update)
     is distinct from p_known_updated_at then
    raise exception 'stale_closing';
  end if;

  insert into public.book_closings as c (user_book_id, user_id, body, is_private)
  values (p_user_book_id, v_user, p_body, coalesce(p_is_private, false))
  on conflict (user_book_id) do update
    set body = excluded.body, is_private = excluded.is_private, updated_at = now();

  return public.get_book_closing(p_user_book_id);
end;
$$;
revoke all on function public.save_book_closing(uuid, text, boolean, timestamptz) from public, anon;
grant execute on function public.save_book_closing(uuid, text, boolean, timestamptz) to authenticated;

-- 덮으며를 지운다. 글이 없어도 오류가 아니다(이때 p_known_updated_at은 null이어야 한다).
-- 저장과 같이, 화면이 본 updated_at이 지금 글과 다르면 지우지 않고 stale_closing을 던진다.
create function public.delete_book_closing(p_user_book_id uuid, p_known_updated_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_finished boolean;
begin
  perform public.assert_account_active();
  if v_user is null then raise exception 'Authentication required'; end if;

  -- 책 행을 잠근다. 글이 아직 없을 때는 잠글 글 행이 없으므로, 두 화면이 같은 순간 처음 남겨도
  -- 한쪽이 끝난 뒤에 다른 쪽이 아래 비교에 닿아 stale_closing을 받는다.
  select ub.is_finished is true into v_finished
  from public.user_books ub where ub.id = p_user_book_id and ub.user_id = v_user
  for update;
  if not found then raise exception 'invalid_book'; end if;
  if not v_finished then raise exception 'not_finished'; end if;

  if (select c.updated_at from public.book_closings c where c.user_book_id = p_user_book_id for update)
     is distinct from p_known_updated_at then
    raise exception 'stale_closing';
  end if;

  delete from public.book_closings c where c.user_book_id = p_user_book_id;

  return public.get_book_closing(p_user_book_id);
end;
$$;
revoke all on function public.delete_book_closing(uuid, timestamptz) from public, anon;
grant execute on function public.delete_book_closing(uuid, timestamptz) to authenticated;

commit;
