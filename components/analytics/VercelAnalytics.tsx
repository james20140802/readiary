'use client';

import { Analytics } from '@vercel/analytics/next';
import { vercelAnalyticsBeforeSend } from '@/lib/analytics/vercel';

type NavigatorWithGpc = Navigator & { globalPrivacyControl?: boolean };

/**
 * 쿠키 없는 방문 통계 — 루트 레이아웃이 시행 시각 이후의 프로덕션에서만 싣는다.
 * 보내기 직전에 주소를 화면 이름으로 바꾸고, 추적 방지 신호가 있으면 보내지 않는다.
 */
export default function VercelAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        const nav = navigator as NavigatorWithGpc;
        return vercelAnalyticsBeforeSend(event, {
          doNotTrack: nav.doNotTrack,
          globalPrivacyControl: nav.globalPrivacyControl,
        });
      }}
    />
  );
}
