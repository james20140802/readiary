-- 저작권 침해 신고 폼(/api/copyright-reports)의 하루 접수 한도. 폼은 로그인 없이 받으므로
-- 한 사람이 운영자 메일함과 가입 메일과 같이 쓰는 발송 한도(Resend 하루 100통)를 다 쓰지 못하게 한다.
-- 신고인의 IP나 다른 식별 정보는 저장하지 않고, 날짜(KST)별 건수만 센다. 한도를 넘으면 신고는 전자우편으로 받는다.
-- 새 객체만 더하므로 옛 코드가 돌아가는 동안 먼저 적용해도 안전하다.
begin;

create table public.copyright_report_quota (
  day date primary key,
  count int not null check (count >= 0)
);
alter table public.copyright_report_quota enable row level security;
revoke all on public.copyright_report_quota from public, anon, authenticated;
grant all on public.copyright_report_quota to service_role;

-- 오늘(KST) 접수 한 건을 차지한다. 한도 안이면 true, 넘었으면 false. 동시 요청은 행 잠금으로 줄을 세운다.
-- 7일이 지난 날짜의 행은 이때 함께 지운다.
create function public.claim_copyright_report(p_daily_limit int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_ok boolean;
begin
  if p_daily_limit is null or p_daily_limit < 1 then raise exception 'daily limit must be positive'; end if;

  delete from public.copyright_report_quota where day < v_day - 7;

  insert into public.copyright_report_quota as q (day, count) values (v_day, 1)
  on conflict (day) do update set count = q.count + 1
    where q.count < p_daily_limit
  returning true into v_ok;

  return coalesce(v_ok, false);
end;
$$;
revoke all on function public.claim_copyright_report(int) from public, anon, authenticated;
grant execute on function public.claim_copyright_report(int) to service_role;

commit;
