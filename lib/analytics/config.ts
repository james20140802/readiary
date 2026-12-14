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
