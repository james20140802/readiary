import { screenName, scrubUrl } from './normalize';

/**
 * 방문 통계로 보내기 직전의 처리 — 처리방침 제5조 제3호, 제7조 제3항.
 * 루트 레이아웃의 클라이언트 컴포넌트가 쓰므로 법적 고지 본문을 불러오지 않는다(모든 화면의 JS에 실린다).
 */

type VisitEvent = { type: 'pageview' | 'event'; url: string };
type PrivacySignals = { doNotTrack?: string | null; globalPrivacyControl?: boolean };

export function vercelAnalyticsBeforeSend<E extends VisitEvent>(
  event: E,
  signals: PrivacySignals
): E | null {
  if (signals.doNotTrack === '1' || signals.globalPrivacyControl === true) return null;
  const url = scrubUrl(event.url);
  return url ? { ...event, url } : null;
}

/**
 * Vercel이 따로 보내는 route 값 — 라이브러리가 경로에서 만든 값은 beforeSend를 거치지 않고,
 * 한글 닉네임의 인코딩이 다르면 그대로 남을 수 있어 우리가 지운 화면 이름으로 덮어쓴다.
 */
export function vercelAnalyticsRoute(pathname: string | null): string | null {
  return pathname ? screenName(pathname) : null;
}
