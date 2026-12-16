-- rls_auto_enable은 Supabase가 붙인 이벤트 트리거 함수다(새 public 테이블에 RLS를 켠다).
-- 정의자 함수인데 anon·authenticated가 /rest/v1/rpc/rls_auto_enable로 부를 수 있게 열려 있었다.
-- 이벤트 트리거는 실행 권한과 무관하게 발동하므로, API 역할의 실행 권한만 거둔다.
-- 이 저장소가 만드는 함수가 아니어서 없는 환경(PGlite 체인 테스트, 새로 만든 DB)에서는 건너뛴다.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
