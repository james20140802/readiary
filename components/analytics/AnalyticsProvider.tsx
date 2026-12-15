'use client';

import { useEffect, type ReactNode } from 'react';
import { startAnalytics } from '@/lib/analytics/client';

/**
 * 이용 분석 시작 — 루트 레이아웃이 계산한 로그인 여부가 정해지거나 바뀔 때마다 한 번 부른다.
 * 꺼져 있는 환경(개발·프리뷰·시행 전)에서는 startAnalytics가 아무것도 하지 않는다.
 */
export default function AnalyticsProvider({
  loggedIn,
  children,
}: {
  loggedIn: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    startAnalytics(loggedIn);
  }, [loggedIn]);
  return <>{children}</>;
}
