import { VERCEL_ANALYTICS_EFFECTIVE_AT } from '@/lib/legal/texts';

/**
 * 쿠키 없는 방문 통계(Vercel Web Analytics)를 실을지 — 서버(루트 레이아웃)에서만 부른다.
 * 프로덕션이고 처리방침 시행 시각이 지났을 때만. 클라이언트 쪽 처리는 vercel-client.ts에 있다.
 */
export function vercelAnalyticsActive(
  vercelEnv: string | undefined,
  now: number = Date.now()
): boolean {
  return vercelEnv === 'production' && now >= Date.parse(VERCEL_ANALYTICS_EFFECTIVE_AT);
}
