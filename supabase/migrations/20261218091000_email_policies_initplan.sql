-- 이메일 수신 설정·동의 이력의 본인 읽기 정책이 auth.uid()를 줄마다 다시 부르지 않게 한다(Supabase 경고 auth_rls_initplan).
-- 이름·명령·대상 역할은 그대로 두고 조건식만 바꾼다. 보이는 줄은 달라지지 않는다.
alter policy email_preferences_owner on public.email_preferences
  using (user_id = (select auth.uid()));
alter policy email_events_owner on public.email_consent_events
  using (user_id = (select auth.uid()));
