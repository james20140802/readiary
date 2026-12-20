-- 저작권 침해 신고 보관과 알림 계약. 메모리 안의 격리된 DB에서만 실행하고, 실패는 raise exception으로 알린다.

create schema t;
create function t.submit(p_limit int) returns text language sql as $$
  select public.submit_copyright_report('권리자', 'owner@example.com', null, '어떤 책', null,
    '공유 링크', '등록 번호', null, p_limit);
$$;

-- 하루 상한까지만 받고, 그 뒤로는 'full'이다.
do $$
declare got text[] := '{}';
begin
  for i in 1..4 loop
    got := got || t.submit(3);
  end loop;
  if got <> array['ok', 'ok', 'ok', 'full'] then raise exception 'daily limit: got %', got; end if;
  if (select count(*) from public.copyright_reports) <> 3 then raise exception 'must store 3 reports'; end if;
end;
$$;

-- 상한은 1 이상이어야 한다.
do $$
declare failed boolean := false;
begin
  begin
    perform t.submit(0);
  exception when others then
    failed := true;
  end;
  if not failed then raise exception 'zero limit must fail'; end if;
end;
$$;

-- 알림은 새 신고 건수를 돌려주고 하루 한 번만 차지한다.
do $$
declare n int;
begin
  n := public.claim_copyright_notice();
  if n <> 3 then raise exception 'first notice must count 3, got %', n; end if;
  n := public.claim_copyright_notice();
  if n <> 0 then raise exception 'second notice the same day must be 0, got %', n; end if;
end;
$$;

-- 메일을 못 보내 되돌리면 다시 차지할 수 있다.
do $$
declare n int;
begin
  perform public.release_copyright_notice();
  n := public.claim_copyright_notice();
  if n <> 3 then raise exception 'released notice must be claimable again, got %', n; end if;
end;
$$;

-- 지난 알림 뒤로 들어온 신고만 센다. 어제 보낸 알림이 있으면 그 뒤의 신고만 새 신고다.
do $$
declare n int;
begin
  update public.copyright_report_notices set day = day - 1, sent_at = now() - interval '1 minute';
  update public.copyright_reports set created_at = now() - interval '2 minutes';
  perform t.submit(100);
  n := public.claim_copyright_notice();
  if n <> 1 then raise exception 'only reports after the last notice count, got %', n; end if;
end;
$$;

-- 새 신고가 없으면 알림을 차지하지 않는다.
do $$
declare n int;
begin
  delete from public.copyright_report_notices;
  insert into public.copyright_report_notices (day, sent_at, report_count)
    values ((now() at time zone 'Asia/Seoul')::date - 1, now(), 1);
  n := public.claim_copyright_notice();
  if n <> 0 then raise exception 'no new reports must give 0, got %', n; end if;
  if exists (select 1 from public.copyright_report_notices where day = (now() at time zone 'Asia/Seoul')::date) then
    raise exception 'must not claim a notice without new reports';
  end if;
end;
$$;

-- 처리가 끝난 지 1년이 지난 신고는 지운다. 처리 전 신고는 오래돼도 남긴다.
do $$
begin
  update public.copyright_reports set handled_at = now() - interval '13 months'
    where id = (select id from public.copyright_reports order by created_at limit 1);
  insert into public.copyright_reports (created_at, name, email, work_title, location, evidence)
    values (now() - interval '3 years', '오래됨', 'old@example.com', '책', '위치', '근거');
  perform t.submit(100);
  if (select count(*) from public.copyright_reports where handled_at < now() - interval '1 year') <> 0 then
    raise exception 'handled reports older than a year must be removed';
  end if;
  if not exists (select 1 from public.copyright_reports where name = '오래됨') then
    raise exception 'unhandled reports must stay';
  end if;
end;
$$;

-- 서버 말고는 아무도 부르거나 읽지 못한다.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if has_function_privilege(r, 'public.submit_copyright_report(text,text,text,text,text,text,text,text,int)', 'execute') then
      raise exception '% must not submit directly', r;
    end if;
    if has_function_privilege(r, 'public.claim_copyright_notice()', 'execute') then raise exception '% must not claim', r; end if;
    if has_function_privilege(r, 'public.release_copyright_notice()', 'execute') then raise exception '% must not release', r; end if;
    if has_table_privilege(r, 'public.copyright_reports', 'select') then raise exception '% must not read reports', r; end if;
    if has_table_privilege(r, 'public.copyright_report_notices', 'select') then raise exception '% must not read notices', r; end if;
  end loop;
  if not has_function_privilege('service_role', 'public.submit_copyright_report(text,text,text,text,text,text,text,text,int)', 'execute') then
    raise exception 'service_role must submit';
  end if;
end;
$$;
