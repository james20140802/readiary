-- 저작권 신고 하루 한도 계약. 메모리 안의 격리된 DB에서만 실행하고, 실패는 raise exception으로 알린다.

-- 한도까지만 true이고, 그 뒤로는 false다.
do $$
declare got boolean[] := '{}';
begin
  for i in 1..4 loop
    got := got || public.claim_copyright_report(3);
  end loop;
  if got <> array[true, true, true, false] then raise exception 'daily limit: got %', got; end if;
  if (select count from public.copyright_report_quota) <> 3 then raise exception 'count must stop at the limit'; end if;
end;
$$;

-- 한도는 1 이상이어야 한다.
do $$
declare failed boolean := false;
begin
  begin
    perform public.claim_copyright_report(0);
  exception when others then
    failed := true;
  end;
  if not failed then raise exception 'zero limit must fail'; end if;
end;
$$;

-- 7일이 지난 날의 기록은 지운다.
do $$
begin
  insert into public.copyright_report_quota (day, count) values ((now() at time zone 'Asia/Seoul')::date - 8, 5);
  perform public.claim_copyright_report(3);
  if exists (select 1 from public.copyright_report_quota where day < (now() at time zone 'Asia/Seoul')::date - 7) then
    raise exception 'old days must be removed';
  end if;
end;
$$;

-- 로그인한 회원도, 로그인하지 않은 사람도 직접 부르거나 표를 읽지 못한다.
do $$
begin
  if has_function_privilege('anon', 'public.claim_copyright_report(int)', 'execute') then raise exception 'anon must not execute'; end if;
  if has_function_privilege('authenticated', 'public.claim_copyright_report(int)', 'execute') then raise exception 'authenticated must not execute'; end if;
  if not has_function_privilege('service_role', 'public.claim_copyright_report(int)', 'execute') then raise exception 'service_role must execute'; end if;
  if has_table_privilege('anon', 'public.copyright_report_quota', 'select') then raise exception 'anon must not read'; end if;
  if has_table_privilege('authenticated', 'public.copyright_report_quota', 'select') then raise exception 'authenticated must not read'; end if;
end;
$$;
