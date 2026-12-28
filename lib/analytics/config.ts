/**
 * 이용 분석(PostHog)을 켤지 — 프로덕션이고, 키가 있고, 처리방침 시행 시각이 지났을 때만.
 * 시행 시각은 lib/legal/texts.ts의 `ANALYTICS_EFFECTIVE_AT`과 같은 값을 환경변수로 둔다.
 */

/** `VERCEL_ENV`, `NEXT_PUBLIC_POSTHOG_KEY`, `ANALYTICS_EFFECTIVE_AT`을 읽는다 */
type AnalyticsEnv = Record<string, string | undefined>;

export function analyticsActive(
  env: AnalyticsEnv = process.env,
  now: number = Date.now()
): boolean {
  const effective = Date.parse(env.ANALYTICS_EFFECTIVE_AT ?? '');
  return (
    env.VERCEL_ENV === 'production' &&
    Boolean(env.NEXT_PUBLIC_POSTHOG_KEY) &&
    Number.isFinite(effective) &&
    now >= effective
  );
}

/**
 * 오류 기록(PostHog `$exception`)을 보내기 시작하는 시각 — 2026년 12월 29일 공고한 처리방침 개정의
 * 오류 기록 부분 시행일(lib/legal/texts.ts `ERROR_TRACKING_PRIVACY_EFFECTIVE`) 0시, KST. 공고 뒤 30일(방침 제11조).
 * 환경변수가 아니라 코드에 둔다 — 시행일 전에는 어떤 설정으로도 켜지지 않게 한다.
 * 브라우저 번들에 법적 고지 본문을 싣지 않으려고 texts.ts가 아니라 여기에 둔다.
 */
export const ERROR_TRACKING_EFFECTIVE_AT = '2027-01-28T00:00:00+09:00';

/** 오류 기록을 보낼 수 있는 때인가 — 이용 분석이 켜져 있다는 전제 위에서만 쓴다 */
export function errorTrackingActive(now: number = Date.now()): boolean {
  return now >= Date.parse(ERROR_TRACKING_EFFECTIVE_AT);
}

/**
 * 브라우저에서 같은 판정 — Next가 빌드 때 값을 박아 넣도록 `process.env.NEXT_PUBLIC_*`를 직접 읽는다.
 * 켜지지 않으면 null.
 */
export function analyticsClientConfig(now: number = Date.now()): { key: string } | null {
  const env = {
    VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    ANALYTICS_EFFECTIVE_AT: process.env.NEXT_PUBLIC_ANALYTICS_EFFECTIVE_AT,
  };
  return analyticsActive(env, now) ? { key: env.NEXT_PUBLIC_POSTHOG_KEY as string } : null;
}
