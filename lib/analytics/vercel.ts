import { VERCEL_ANALYTICS_EFFECTIVE_AT } from '@/lib/legal/texts';
import { scrubUrl } from './normalize';

/**
 * 쿠키 없는 방문 통계(Vercel Web Analytics) — 처리방침 제5조 제3호, 제7조 제3항.
 * 시행 시각 전과 프로덕션 밖에서는 스크립트를 싣지 않고, 추적 방지 신호가 있으면 보내지 않는다.
 */

type VisitEvent = { type: 'pageview' | 'event'; url: string };
type PrivacySignals = { doNotTrack?: string | null; globalPrivacyControl?: boolean };

export function vercelAnalyticsActive(
  vercelEnv: string | undefined,
  now: number = Date.now()
): boolean {
  return vercelEnv === 'production' && now >= Date.parse(VERCEL_ANALYTICS_EFFECTIVE_AT);
}

export function vercelAnalyticsBeforeSend<E extends VisitEvent>(
  event: E,
  signals: PrivacySignals
): E | null {
  if (signals.doNotTrack === '1' || signals.globalPrivacyControl === true) return null;
  const url = scrubUrl(event.url);
  return url ? { ...event, url } : null;
}
