-- 저작권 침해 신고(/copyright 폼)를 DB에 보관한다. 폼은 로그인 없이 받으므로, 신고 내용을 메일로 보내지 않고
-- 여기에 쌓은 뒤 운영자에게는 "새 신고 n건" 알림만 하루 한 통까지 보낸다(내용·신고인 정보는 메일에 넣지 않는다).
-- 서버(service_role)만 읽고 쓴다. 운영자는 Supabase 대시보드에서 보고, 처리가 끝나면 handled_at을 채운다.
-- 처리가 끝난 날부터 1년이 지난 신고는 다음 접수나 알림 때 지운다(개인정보처리방침 제3조 제8항).
-- 새 객체만 더하므로 옛 코드가 돌아가는 동안 먼저 적용해도 안전하다.
begin;

create table public.copyright_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 60),
  email text not null check (char_length(email) between 3 and 254),
  phone text check (char_length(phone) <= 30),
  work_title text not null check (char_length(work_title) between 1 and 200),
  work_author text check (char_length(work_author) <= 100),
  location text not null check (char_length(location) between 1 and 500),
  evidence text not null check (char_length(evidence) between 1 and 2000),
  details text check (char_length(details) <= 2000),
  -- 운영자가 처리를 마친 때. 이 날부터 1년 뒤 지운다.
  handled_at timestamptz,
  -- 이 신고를 알린 알림 메일의 날(KST). 비어 있으면 아직 알리지 않은 신고다.
  notice_day date,
  memo text
);
create index copyright_reports_created_at_idx on public.copyright_reports (created_at);
create index copyright_reports_unnoticed_idx on public.copyright_reports (created_at) where notice_day is null;
alter table public.copyright_reports enable row level security;
revoke all on public.copyright_reports from public, anon, authenticated;
grant all on public.copyright_reports to service_role;

-- 알림 메일을 차지한 날(KST). 하루 한 통을 넘지 않게 한다. 어떤 신고를 알렸는지는 신고 행의 notice_day가 기록한다.
-- 메일을 보낸 뒤 confirmed_at을 채운다. 10분이 지나도 비어 있으면(보내다 멈췄거나 되돌리기도 실패) 다음 차지가 되돌린다.
create table public.copyright_report_notices (
  day date primary key,
  claimed_at timestamptz not null default now(),
  confirmed_at timestamptz,
  report_count int not null check (report_count > 0)
);
alter table public.copyright_report_notices enable row level security;
revoke all on public.copyright_report_notices from public, anon, authenticated;
grant all on public.copyright_report_notices to service_role;

-- 신고 한 건을 받는다. 오늘(KST) 받은 신고가 p_daily_limit 건이면 받지 않고 'full'을 돌려준다(폼을 막는 자동 요청이
-- DB를 채우지 못하게). 동시 요청은 잠금으로 줄을 세운다. 받으면 'ok'.
create function public.submit_copyright_report(
  p_name text, p_email text, p_phone text, p_work_title text, p_work_author text,
  p_location text, p_evidence text, p_details text, p_daily_limit int
)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_today_start timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  if p_daily_limit is null or p_daily_limit < 1 then raise exception 'daily limit must be positive'; end if;
  perform pg_advisory_xact_lock(hashtext('public.copyright_reports'));

  delete from public.copyright_reports where handled_at < now() - interval '1 year';

  if (select count(*) from public.copyright_reports where created_at >= v_today_start) >= p_daily_limit then
    return 'full';
  end if;

  insert into public.copyright_reports
    (name, email, phone, work_title, work_author, location, evidence, details)
  values
    (p_name, p_email, p_phone, p_work_title, p_work_author, p_location, p_evidence, p_details);
  return 'ok';
end;
$$;
revoke all on function public.submit_copyright_report(text, text, text, text, text, text, text, text, int)
  from public, anon, authenticated;
grant execute on function public.submit_copyright_report(text, text, text, text, text, text, text, text, int)
  to service_role;

-- 오늘(KST) 알림을 아직 보내지 않았고 아직 알리지 않은 신고가 있으면, 그 신고들에 오늘 날짜를 찍고 그 날과 건수를 돌려준다.
-- 보낼 것이 없거나 오늘 이미 보냈으면 행을 돌려주지 않는다. 이 함수가 끝난 뒤에 저장된 신고는 notice_day가 비어 있으므로
-- 다음 알림이 센다(접수와 알림이 겹쳐도 빠지는 신고가 없다). 메일을 보내지 못하면 돌려받은 날로 release_copyright_notice를 부른다.
create function public.claim_copyright_notice()
returns table (notice_day date, report_count int)
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtext('public.copyright_report_notices'));

  -- 보냈다는 확인 없이 10분이 지난 차지는 되돌린다 — 그 신고들은 이번이나 다음 알림이 다시 센다
  update public.copyright_reports r set notice_day = null
    where r.notice_day in (
      select n.day from public.copyright_report_notices n
      where n.confirmed_at is null and n.claimed_at < now() - interval '10 minutes'
    );
  delete from public.copyright_report_notices n
    where n.confirmed_at is null and n.claimed_at < now() - interval '10 minutes';

  if exists (select 1 from public.copyright_report_notices n where n.day = v_day) then return; end if;

  delete from public.copyright_reports r where r.handled_at < now() - interval '1 year';
  delete from public.copyright_report_notices n where n.day < v_day - 30;

  update public.copyright_reports r set notice_day = v_day where r.notice_day is null;
  get diagnostics v_count = row_count;
  if v_count = 0 then return; end if;

  insert into public.copyright_report_notices (day, report_count) values (v_day, v_count);
  return query select v_day, v_count;
end;
$$;
revoke all on function public.claim_copyright_notice() from public, anon, authenticated;
grant execute on function public.claim_copyright_notice() to service_role;

-- 메일을 보냈다고 확인한다. 확인하지 못해도 10분 뒤 다음 차지가 되돌려 다시 보낸다(빠지느니 두 번 가는 쪽).
create function public.confirm_copyright_notice(p_day date)
returns void
language sql security definer set search_path = '' as $$
  update public.copyright_report_notices set confirmed_at = now() where day = p_day;
$$;
revoke all on function public.confirm_copyright_notice(date) from public, anon, authenticated;
grant execute on function public.confirm_copyright_notice(date) to service_role;

-- 차지한 알림을 되돌린다 — 메일을 보내지 못했을 때 다음 접수나 정기 작업이 다시 보내게 한다.
-- 자정을 넘겨 되돌려도 차지한 그날(p_day)의 표시만 지운다.
create function public.release_copyright_notice(p_day date)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_day is null then raise exception 'day is required'; end if;
  perform pg_advisory_xact_lock(hashtext('public.copyright_report_notices'));
  update public.copyright_reports r set notice_day = null where r.notice_day = p_day;
  delete from public.copyright_report_notices n where n.day = p_day and n.confirmed_at is null;
end;
$$;
revoke all on function public.release_copyright_notice(date) from public, anon, authenticated;
grant execute on function public.release_copyright_notice(date) to service_role;

commit;
