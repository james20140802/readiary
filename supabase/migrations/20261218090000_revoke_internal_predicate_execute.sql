-- 로그인한 사용자가 부를 수 있는 SECURITY DEFINER 함수를 훑어(2026-12-18, 63개), 다른 정의자 함수 안에서만 불리는
-- 세 함수의 실행 권한을 authenticated에서 거둔다. 앱 코드·RLS 정책·호출자 권한 함수·트리거 어디서도 직접 부르지 않는다.
--   assert_account_active    쓰기 RPC의 첫 줄에서만 부른다
--   can_view_debate          토론 RPC와 can_see_debate_notification 안에서만 부른다(토론 테이블에는 정책이 없다)
--   debate_can_see_answer    토론 RPC와 can_see_debate_notification 안에서만 부른다
-- 정의자 함수 안의 호출은 함수 주인의 권한으로 확인하므로 이 함수들을 부르는 RPC는 그대로 동작한다.
-- 남은 60개는 앱이 RPC로 부르거나(55), RLS 정책이 쓰거나(can_see_debate_notification, can_view_monthly_excerpt,
-- entry_reflections_enabled, is_account_active), 호출자 권한 함수가 부른다(friend_feed_monthly_excerpts).
revoke execute on function public.assert_account_active() from public, anon, authenticated;
revoke execute on function public.can_view_debate(uuid) from public, anon, authenticated;
revoke execute on function public.debate_can_see_answer(uuid, uuid, timestamptz) from public, anon, authenticated;
