-- 분석 설정 계약. 메모리 안의 격리된 DB에서만 실행하고, 실패는 raise exception으로 알린다.
-- 역할: A(…001)·B(…002)는 남남, C(…003)는 A의 친구, G(…007)는 탈퇴 유예 중인 계정이다.
create schema t;
grant usage on schema t to authenticated, anon;

create function t.as_user(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, false);
$$;
create function t.eq(p_label text, p_got jsonb, p_want jsonb) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then raise exception '%: got % want %', p_label, p_got, p_want; end if;
end;
$$;
create function t.id(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;

insert into auth.users(id) select t.id(n) from unnest(array[1, 2, 3, 7]) n;
insert into public.profiles(id, name, nickname, tag) select id, 'Test', id::text, '0001' from auth.users;
insert into public.friends(user_id, friend_id, status, accepted_at) values (t.id(1), t.id(3), 'accepted', now());

-- 같은 사람이 여러 번 불러도 식별자가 같다.
do $$
declare v1 uuid; v2 uuid;
begin
  perform t.as_user(t.id(1));
  select analytics_id into v1 from public.ensure_analytics_settings();
  select analytics_id into v2 from public.ensure_analytics_settings();
  if v1 is null or v1 <> v2 then raise exception 'ensure must be stable: % %', v1, v2; end if;
  if (select opted_out from public.ensure_analytics_settings()) then raise exception 'default must be opted in'; end if;
  perform t.as_user(t.id(2));
  perform public.ensure_analytics_settings();
  if v1 = (select analytics_id from public.ensure_analytics_settings()) then raise exception 'ids must differ per user'; end if;
end;
$$;

-- 본인 행만 읽는다. 남도 친구도 읽거나 고칠 수 없다.
set role authenticated;
do $$
declare n int;
begin
  perform t.as_user(t.id(2));
  select count(*) into n from public.analytics_settings;
  if n <> 1 then raise exception 'B must see only own row, saw %', n; end if;
  select count(*) into n from public.analytics_settings where user_id = t.id(1);
  if n <> 0 then raise exception 'B must not read A row'; end if;
  begin
    update public.analytics_settings set opted_out = true where user_id = t.id(1);
    raise exception 'B must not update A row';
  exception when insufficient_privilege then null; end;
  perform t.as_user(t.id(3));
  select count(*) into n from public.analytics_settings where user_id = t.id(1);
  if n <> 0 then raise exception 'friend C must not read A row'; end if;
  -- 직접 쓰기는 권한이 없다.
  begin
    update public.analytics_settings set opted_out = true where user_id = t.id(3);
    raise exception 'direct update must fail';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.analytics_settings(user_id) values (t.id(3));
    raise exception 'direct insert must fail';
  exception when insufficient_privilege then null; end;
end;
$$;

-- 삭제 대기 큐는 로그인 사용자가 읽을 수 없다.
do $$
begin
  begin
    perform count(*) from public.analytics_deletion_queue;
    raise exception 'queue select must fail';
  exception when insufficient_privilege then null; end;
  begin
    perform public.enqueue_analytics_deletion(t.id(1));
    raise exception 'enqueue must fail for authenticated';
  exception when insufficient_privilege then null; end;
  begin
    perform public.get_analytics_identity_for(t.id(1));
    raise exception 'get_analytics_identity_for must fail for authenticated';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;
set role anon;
do $$
begin
  begin
    perform public.ensure_analytics_settings();
    raise exception 'anon ensure must fail';
  exception when insufficient_privilege then null; end;
  begin
    perform public.get_analytics_identity_for(t.id(1));
    raise exception 'anon get_analytics_identity_for must fail';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;

-- 끄기 설정.
set role authenticated;
do $$
begin
  perform t.as_user(t.id(1));
  perform public.set_analytics_opt_out(true);
  if not (select opted_out from public.ensure_analytics_settings()) then raise exception 'opt out must stick'; end if;
  perform public.set_analytics_opt_out(false);
  if (select opted_out from public.ensure_analytics_settings()) then raise exception 'opt in must stick'; end if;
  -- 행이 없어도 만든다.
  perform t.as_user(t.id(3));
  perform public.set_analytics_opt_out(true);
  if not (select opted_out from public.ensure_analytics_settings()) then raise exception 'set must create row'; end if;
  -- null은 거부하고 끈 설정을 그대로 둔다(null을 "켬"으로 바꾸지 않는다).
  begin
    perform public.set_analytics_opt_out(null);
    raise exception 'null opt out must fail';
  exception when others then
    if sqlerrm <> 'opted_out is required' then raise; end if;
  end;
  if not (select opted_out from public.ensure_analytics_settings()) then raise exception 'null must not opt in'; end if;
end;
$$;

reset role;

-- 로그인하지 않으면 거부한다.
set role authenticated;
do $$
begin
  perform set_config('request.jwt.claims', '', false);
  begin
    perform public.ensure_analytics_settings();
    raise exception 'unauth ensure must fail';
  exception when others then
    if sqlerrm <> 'Authentication required' then raise; end if;
  end;
  begin
    perform public.set_analytics_opt_out(true);
    raise exception 'unauth set must fail';
  exception when others then
    if sqlerrm <> 'Authentication required' then raise; end if;
  end;
end;
$$;

reset role;

-- 탈퇴 유예 중이면 저장된 값과 상관없이 끈 것으로 돌려준다. 복구하면 원래 값이다.
do $$
declare v uuid;
begin
  perform t.as_user(t.id(7));
  select analytics_id into v from public.ensure_analytics_settings();
  if (select opted_out from public.ensure_analytics_settings()) then raise exception 'G active must be opted in'; end if;
  reset role;
  insert into public.account_deletions (user_id, purge_after) values (t.id(7), now() + interval '14 days');
  -- 서버용 읽기도 같은 결과: 유예 중이면 끔, 행이 없으면 만들지 않고 0행.
  if not (select opted_out from public.get_analytics_identity_for(t.id(7))) then raise exception 'for: G pending must be opted out'; end if;
  if exists (select 1 from public.get_analytics_identity_for(t.id(2)) where opted_out) then raise exception 'for: B must be opted in'; end if;
  if exists (select 1 from public.get_analytics_identity_for(t.id(5))) then raise exception 'for: no row must return nothing'; end if;
  if exists (select 1 from public.analytics_settings where user_id = t.id(5)) then raise exception 'for: must not create row'; end if;
  set role authenticated;
  perform t.as_user(t.id(7));
  if not (select opted_out from public.ensure_analytics_settings()) then raise exception 'G pending must be opted out'; end if;
  if (select analytics_id from public.ensure_analytics_settings()) <> v then raise exception 'G id must stay'; end if;
  reset role;
  delete from public.account_deletions where user_id = t.id(7);
  if not (select opted_out from public.get_analytics_identity_for(t.id(7))) is false then raise exception 'for: G restored must be opted in'; end if;
  set role authenticated;
  perform t.as_user(t.id(7));
  if (select opted_out from public.ensure_analytics_settings()) then raise exception 'G restored must be opted in'; end if;
end;
$$;

reset role;

-- 삭제 대기: 중복은 무시하고, 행이 없으면 아무것도 안 하며, 사용자가 지워져도 큐 행이 남는다.
do $$
declare v uuid; n int;
begin
  select analytics_id into v from public.analytics_settings where user_id = t.id(1);
  perform public.enqueue_analytics_deletion(t.id(1));
  perform public.enqueue_analytics_deletion(t.id(1));
  perform public.enqueue_analytics_deletion(t.id(99));
  select count(*) into n from public.analytics_deletion_queue;
  if n <> 1 then raise exception 'queue must hold 1 row, has %', n; end if;
  delete from auth.users where id = t.id(1);
  if exists (select 1 from public.analytics_settings where user_id = t.id(1)) then raise exception 'settings must cascade'; end if;
  if not exists (select 1 from public.analytics_deletion_queue where analytics_id = v and attempts = 0) then
    raise exception 'queue row must survive user deletion';
  end if;
end;
$$;
