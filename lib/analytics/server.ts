import { after } from 'next/server';
import { PostHog } from 'posthog-node';
import { v5 as uuidv5 } from 'uuid';
import { analyticsActive } from '@/lib/analytics/config';
import type { ServerEvent } from '@/lib/analytics/events';
import { getAnalyticsIdentityFor } from '@/lib/analytics/settings';

/** 같은 dedupeKey가 항상 같은 이벤트 uuid가 되도록 고정한 네임스페이스 */
const NAMESPACE = '3f1c5a52-7a1e-4b0f-9d5b-2e6a8c4f7d10';
const HOST = 'https://eu.i.posthog.com';

type Lazy = () => Promise<ServerEvent | null> | ServerEvent | null;

/**
 * DB 저장이 실제로 성공한 뒤 부른다. 응답을 막지 않고(`after`), 어떤 실패도 요청에 번지지 않는다.
 * 이벤트는 값 대신 늦게 계산하는 함수여도 된다 — 켜짐·동의 판정을 지난 뒤에만 계산해 불필요한 질의를 줄인다.
 * 속성에는 사용자·기록·책 id와 본문을 넣지 않는다.
 */
export function trackServer(
  userId: string,
  event: ServerEvent | Lazy,
  opts: { dedupeKey: string }
): void {
  try {
    after(async () => {
      let name = typeof event === 'function' ? 'unknown' : event.name;
      try {
        if (!analyticsActive()) return;
        const identity = await getAnalyticsIdentityFor(userId);
        if (!identity || identity.optedOut) return;
        const resolved = typeof event === 'function' ? await event() : event;
        if (!resolved) return;
        name = resolved.name;
        const { name: eventName, ...properties } = resolved;
        const client = new PostHog(process.env.NEXT_PUBLIC_POSTHOG_KEY as string, {
          host: HOST,
          flushAt: 1,
          flushInterval: 0,
          disableGeoip: true,
        });
        try {
          client.capture({
            distinctId: identity.analyticsId,
            event: eventName,
            properties,
            uuid: uuidv5(opts.dedupeKey, NAMESPACE),
          });
        } finally {
          await client.shutdown();
        }
      } catch {
        console.warn('analytics_capture_failed', name);
      }
    });
  } catch {
    console.warn('analytics_capture_failed', typeof event === 'function' ? 'unknown' : event.name);
  }
}
