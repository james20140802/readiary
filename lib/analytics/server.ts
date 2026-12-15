import { headers } from 'next/headers';
import { after } from 'next/server';
import { PostHog } from 'posthog-node';
import { v5 as uuidv5 } from 'uuid';
import { analyticsActive } from '@/lib/analytics/config';
import type { ServerEvent } from '@/lib/analytics/events';
import { getAnalyticsIdentityFor } from '@/lib/analytics/settings';

/** 같은 dedupeKey가 항상 같은 이벤트 uuid가 되도록 고정한 네임스페이스 */
const NAMESPACE = '3f1c5a52-7a1e-4b0f-9d5b-2e6a8c4f7d10';
const HOST = 'https://eu.i.posthog.com';
const SEND_TIMEOUT_MS = 3_000;

type Lazy = () => Promise<ServerEvent | null> | ServerEvent | null;

/** 브라우저의 추적 방지 신호(Global Privacy Control·Do Not Track) — 처리방침 제7조 제3항 */
export function hasPrivacySignal(h: Pick<Headers, 'get'>): boolean {
  return h.get('sec-gpc') === '1' || h.get('dnt') === '1';
}

/** 이 요청의 신호를 지금(응답 전) 읽기 시작한다. 요청 밖이라 읽을 수 없으면 신호가 없는 것으로 본다 */
function readRequestSignal(): Promise<boolean> {
  try {
    return Promise.resolve(headers())
      .then(hasPrivacySignal)
      .catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

/**
 * DB 저장이 실제로 성공한 뒤 부른다. 응답을 막지 않고(`after`), 어떤 실패도 요청에 번지지 않는다.
 * 이벤트는 값 대신 늦게 계산하는 함수여도 된다 — 켜짐·동의 판정을 지난 뒤에만 계산해 불필요한 질의를 줄인다.
 * 속성에는 사용자·기록·책 id와 본문을 넣지 않는다.
 *
 * 요청에 추적 방지 신호가 있으면 보내지 않는다(로그인 여부와 상관없이 — 처리방침 제7조 제3항).
 * 신호는 요청한 사람의 것이므로, 요청한 사람이 아닌 상대의 이벤트(친구 수락의 요청자 쪽 등)는
 * `requestSignal: false`로 이 요청의 신호를 적용하지 않는다. 그 사람의 끄기 설정은 그대로 지킨다.
 */
export function trackServer(
  userId: string,
  event: ServerEvent | Lazy,
  opts: { dedupeKey: string; requestSignal?: boolean }
): void {
  try {
    const signal = opts.requestSignal === false ? Promise.resolve(false) : readRequestSignal();
    after(async () => {
      let name = typeof event === 'function' ? 'unknown' : event.name;
      try {
        if (!analyticsActive()) return;
        if (await signal) return;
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
          // 응답 뒤(after)라도 함수 실행 시간을 오래 붙잡지 않는다 — 실패하면 그 이벤트는 버린다
          fetchRetryCount: 0,
          requestTimeout: SEND_TIMEOUT_MS,
        });
        try {
          client.capture({
            distinctId: identity.analyticsId,
            event: eventName,
            properties,
            uuid: uuidv5(opts.dedupeKey, NAMESPACE),
          });
        } finally {
          await client.shutdown(SEND_TIMEOUT_MS);
        }
      } catch {
        console.warn('analytics_capture_failed', name);
      }
    });
  } catch {
    console.warn('analytics_capture_failed', typeof event === 'function' ? 'unknown' : event.name);
  }
}
