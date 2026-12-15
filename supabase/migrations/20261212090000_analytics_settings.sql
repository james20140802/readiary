-- 방문·사용 분석의 식별자와 끄기 설정. 분석 서비스에는 이메일·사용자 id 대신 이 무작위 식별자만 보낸다.
-- 테이블은 본인 읽기만 열고, 쓰기는 아래 RPC로만 한다.
-- 새 객체만 더하므로 옛 코드가 돌아가는 동안 먼저 적용해도 안전하다.
begin;

create table public.analytics_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  analytics_id uuid not null unique default gen_random_uuid(),
  opted_out boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.analytics_settings enable row level security;
revoke all on public.analytics_settings from public, anon, authenticated;
grant select on public.analytics_settings to authenticated;
grant all on public.analytics_settings to service_role;

create policy "analytics_settings_select_own" on public.analytics_settings
  for select to authenticated
  using (user_id = (select auth.uid()));

-- 계정이 지워진 뒤에도 분석 서비스의 기록을 지울 수 있도록 식별자만 남기는 큐. 사용자 외래키가 없고 서버만 다룬다.
create table public.analytics_deletion_queue (
  analytics_id uuid primary key,
  requested_at timestamptz not null default now(),
  attempts int not null default 0,
  last_error_code text
);
alter table public.analytics_deletion_queue enable row level security;
revoke all on public.analytics_deletion_queue from public, anon, authenticated;
grant all on public.analytics_deletion_queue to service_role;

-- 내 식별자와 끄기 여부. 행이 없으면 만든다. 탈퇴 유예 중에는 저장된 값과 상관없이 끈 것으로 돌려준다.
create function public.ensure_analytics_settings()
returns table (analytics_id uuid, opted_out boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  insert into public.analytics_settings (user_id) values (v_user) on conflict (user_id) do nothing;

  return query
  select s.analytics_id,
         s.opted_out or exists (select 1 from public.account_deletions d where d.user_id = v_user)
  from public.analytics_settings s
  where s.user_id = v_user;
end;
$$;
revoke all on function public.ensure_analytics_settings() from public, anon;
grant execute on function public.ensure_analytics_settings() to authenticated, service_role;

-- 내 끄기 설정을 바꾼다. 행이 없으면 만든다.
create function public.set_analytics_opt_out(p_opted_out boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  -- null을 "켬"으로 바꾸면 끈 독자가 모르게 다시 켜질 수 있다
  if p_opted_out is null then raise exception 'opted_out is required'; end if;

  insert into public.analytics_settings (user_id, opted_out) values (v_user, p_opted_out)
  on conflict (user_id) do update set opted_out = excluded.opted_out, updated_at = now();
end;
$$;
revoke all on function public.set_analytics_opt_out(boolean) from public, anon;
grant execute on function public.set_analytics_opt_out(boolean) to authenticated;

-- 탈퇴 삭제 전에 서버가 부른다. 해당 사용자의 식별자를 큐에 넣는다(행이 없으면 아무것도 안 하고, 중복은 무시한다).
create function public.enqueue_analytics_deletion(p_user uuid)
returns void
language sql security definer set search_path = '' as $$
  insert into public.analytics_deletion_queue (analytics_id)
  select s.analytics_id from public.analytics_settings s where s.user_id = p_user
  on conflict (analytics_id) do nothing;
$$;
revoke all on function public.enqueue_analytics_deletion(uuid) from public, anon, authenticated;
grant execute on function public.enqueue_analytics_deletion(uuid) to service_role;

-- 서버가 사용자 id로 식별자와 끄기 여부를 읽는다. ensure와 같이 탈퇴 유예 중이면 끈 것으로 돌려주고, 행은 만들지 않는다.
create function public.get_analytics_identity_for(p_user uuid)
returns table (analytics_id uuid, opted_out boolean)
language sql stable security definer set search_path = '' as $$
  select s.analytics_id,
         s.opted_out or exists (select 1 from public.account_deletions d where d.user_id = p_user)
  from public.analytics_settings s
  where s.user_id = p_user;
$$;
revoke all on function public.get_analytics_identity_for(uuid) from public, anon, authenticated;
grant execute on function public.get_analytics_identity_for(uuid) to service_role;

commit;
