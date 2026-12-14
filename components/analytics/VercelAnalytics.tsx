'use client';

import type { ComponentProps } from 'react';
import { usePathname } from 'next/navigation';
import { Analytics } from '@vercel/analytics/next';
import { vercelAnalyticsBeforeSend, vercelAnalyticsRoute } from '@/lib/analytics/vercel-client';

type NavigatorWithGpc = Navigator & { globalPrivacyControl?: boolean };
/**
 * Next용 래퍼는 타입에서 route를 빼 두지만 실제로는 넘긴 props를 자기가 계산한 route 뒤에 펼친다
 * (@vercel/analytics 2.0.1 dist/next/index.mjs의 AnalyticsComponent). 그래서 넘긴 route가 이긴다.
 */
type AnalyticsWithRoute = ComponentProps<typeof Analytics> & { route: string | null };

/**
 * 쿠키 없는 방문 통계 — 루트 레이아웃이 시행 시각 이후의 프로덕션에서만 싣는다.
 * 주소와 route를 화면 이름으로 바꿔 보내고, 추적 방지 신호가 있으면 보내지 않는다.
 * path는 건드리지 않는다(덮어쓰면 UTM이 담긴 쿼리가 사라진다).
 */
export default function VercelAnalytics() {
  const props: AnalyticsWithRoute = {
    route: vercelAnalyticsRoute(usePathname()),
    beforeSend: (event) => {
      const nav = navigator as NavigatorWithGpc;
      return vercelAnalyticsBeforeSend(event, {
        doNotTrack: nav.doNotTrack,
        globalPrivacyControl: nav.globalPrivacyControl,
      });
    },
  };
  return <Analytics {...props} />;
}
