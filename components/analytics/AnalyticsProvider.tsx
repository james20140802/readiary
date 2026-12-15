'use client';

import { useEffect, type ReactNode } from 'react';
import { resumeAnalytics, syncAnalyticsLogin } from '@/lib/analytics/client';
import { analyticsClientConfig } from '@/lib/analytics/config';
import { createSupabaseClient } from '@/lib/supabase/client';

/**
 * 이용 분석의 로그인 상태 맞추기 — 루트 레이아웃이 계산한 `loggedIn`과 Supabase 인증 이벤트를 함께 따른다.
 * 클라이언트 쪽 로그인(router.push·replace)은 서버 prop을 바로 바꾸지 않으므로(AppShell과 같은 이유)
 * SIGNED_IN·SIGNED_OUT을 직접 듣는다. 같은 상태의 중복 시작은 syncAnalyticsLogin이 걸러 낸다.
 * 꺼져 있는 환경(개발·프리뷰·시행 전)에서는 아무것도 하지 않는다.
 */
export default function AnalyticsProvider({
  loggedIn,
  children,
}: {
  loggedIn: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    syncAnalyticsLogin(loggedIn);
  }, [loggedIn]);

  useEffect(() => {
    if (!analyticsClientConfig()) return;
    let unsubscribe = () => {};
    try {
      const { data } = createSupabaseClient().auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          syncAnalyticsLogin(!!session, session?.user.id ?? null);
        } else if (event === 'SIGNED_OUT') {
          syncAnalyticsLogin(false);
        }
        // TOKEN_REFRESHED·USER_UPDATED·PASSWORD_RECOVERY는 로그인 상태를 바꾸지 않는다
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      /* Supabase를 만들 수 없으면 서버 prop만 따른다 */
    }
    return () => unsubscribe();
  }, []);

  // 새로고침 없이 다른 날 돌아온 독자도 그날의 app_opened를 남기게 한다(하루 한 번은 클라이언트가 지킨다)
  useEffect(() => {
    if (!analyticsClientConfig()) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') resumeAnalytics();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  return <>{children}</>;
}
