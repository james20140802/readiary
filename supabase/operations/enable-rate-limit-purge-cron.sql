-- 계정별 요청 횟수(public.rate_limit_counts)를 매일 지우는 정기 작업. 다시 실행해도 안전하다.
-- 개인정보처리방침은 이 횟수를 늦어도 이틀 안에 지운다고 적는다. take_rate_limit은 요청이 올 때만 지우므로
-- 요청이 없는 날에도 지워지도록 매일 한국 시간 자정 직후에 그날 자정 전에 시작한 창의 행을 모두 지운다.
-- 먼저 마이그레이션 20261228090000_account_rate_limits.sql을 적용하고 pg_cron을 켠다. 비밀값은 쓰지 않는다.
do $$begin
 if to_regprocedure('public.purge_rate_limit_counts(timestamptz)') is null then
  raise exception 'Apply migration 20261228090000_account_rate_limits.sql first';
 end if;
end$$;
-- 다시 실행해도 안전하도록 기존 작업을 먼저 해제한다.
select cron.unschedule(jobid) from cron.job where jobname='readiary-rate-limit-purge';
-- 매일 KST 00:07 (UTC 15:07). pg_cron은 UTC로 해석한다.
select cron.schedule('readiary-rate-limit-purge','7 15 * * *',$job$
 select public.purge_rate_limit_counts();
$job$);
