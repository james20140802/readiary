import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => {
  const capture = vi.fn();
  const shutdown = vi.fn(async () => {});
  return {
    capture,
    shutdown,
    PostHog: vi.fn(function () {
      return { capture, shutdown };
    }),
    pending: [] as Promise<unknown>[],
    getAnalyticsIdentityFor: vi.fn(),
    analyticsActive: vi.fn(),
    headers: vi.fn(),
  };
});
const { capture, shutdown, pending, getAnalyticsIdentityFor, analyticsActive, headers } = m;

vi.mock('posthog-node', () => ({ PostHog: m.PostHog }));
vi.mock('next/server', () => ({
  after: (fn: () => unknown) => {
    m.pending.push(Promise.resolve().then(fn));
  },
}));
vi.mock('next/headers', () => ({ headers: m.headers }));
vi.mock('@/lib/analytics/settings', () => ({
  getAnalyticsIdentityFor: m.getAnalyticsIdentityFor,
}));
vi.mock('@/lib/analytics/config', () => ({ analyticsActive: m.analyticsActive }));

import { trackServer } from '../server';

const flush = () => Promise.all(pending.splice(0));
const EVENT = { name: 'friend_added' } as const;

beforeEach(() => {
  vi.clearAllMocks();
  pending.length = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  analyticsActive.mockReturnValue(true);
  getAnalyticsIdentityFor.mockResolvedValue({ analyticsId: 'anon-1', optedOut: false });
  headers.mockResolvedValue(new Headers());
});

describe('trackServer', () => {
  it('켜져 있고 끄지 않았으면 분석 ID로 한 번 보낸다', async () => {
    trackServer('user-1', { name: 'like_added', target: 'entry' }, { dedupeKey: 'like:1' });
    await flush();
    expect(capture).toHaveBeenCalledTimes(1);
    const arg = capture.mock.calls[0][0];
    expect(arg.distinctId).toBe('anon-1');
    expect(arg.event).toBe('like_added');
    expect(arg.properties).toEqual({ target: 'entry' });
    expect(JSON.stringify(arg)).not.toContain('user-1');
    expect(shutdown).toHaveBeenCalled();
  });

  it('optedOut이면 보내지 않는다', async () => {
    getAnalyticsIdentityFor.mockResolvedValue({ analyticsId: 'anon-1', optedOut: true });
    trackServer('user-1', EVENT, { dedupeKey: 'k' });
    await flush();
    expect(capture).not.toHaveBeenCalled();
  });

  it('식별 정보가 없으면 보내지 않는다', async () => {
    getAnalyticsIdentityFor.mockResolvedValue(null);
    trackServer('user-1', EVENT, { dedupeKey: 'k' });
    await flush();
    expect(capture).not.toHaveBeenCalled();
  });

  it('꺼져 있으면 식별 조회도 하지 않는다', async () => {
    analyticsActive.mockReturnValue(false);
    trackServer('user-1', EVENT, { dedupeKey: 'k' });
    await flush();
    expect(getAnalyticsIdentityFor).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it('capture가 던져도 던지지 않는다', async () => {
    capture.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    const warn = vi.spyOn(console, 'warn');
    expect(() => trackServer('user-1', EVENT, { dedupeKey: 'k' })).not.toThrow();
    await flush();
    expect(warn).toHaveBeenCalledWith('analytics_capture_failed', 'friend_added');
  });

  it('같은 dedupeKey는 같은 uuid, 다르면 다른 uuid', async () => {
    trackServer('user-1', EVENT, { dedupeKey: 'same' });
    trackServer('user-1', EVENT, { dedupeKey: 'same' });
    trackServer('user-1', EVENT, { dedupeKey: 'other' });
    await flush();
    const ids = capture.mock.calls.map((c) => c[0].uuid);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it('이벤트를 늦게 계산하는 함수도 받고, null이면 보내지 않는다', async () => {
    trackServer('u', async () => ({ name: 'like_added', target: 'excerpt' }), { dedupeKey: 'a' });
    trackServer('u', async () => null, { dedupeKey: 'b' });
    trackServer(
      'u',
      async () => {
        throw new Error('count failed');
      },
      { dedupeKey: 'c' }
    );
    await flush();
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sec-gpc', '1'],
    ['dnt', '1'],
  ])('요청에 추적 방지 신호(%s)가 있으면 보내지 않는다', async (name, value) => {
    headers.mockResolvedValue(new Headers({ [name]: value }));
    trackServer('user-1', EVENT, { dedupeKey: 'k' });
    await flush();
    expect(capture).not.toHaveBeenCalled();
    expect(getAnalyticsIdentityFor).not.toHaveBeenCalled();
  });

  it('신호가 0이거나 없으면 보낸다', async () => {
    headers.mockResolvedValue(new Headers({ 'sec-gpc': '0', dnt: '0' }));
    trackServer('user-1', EVENT, { dedupeKey: 'k' });
    await flush();
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('요청 헤더를 응답 전에 읽는다(after 안에서 읽지 않는다)', async () => {
    trackServer('user-1', EVENT, { dedupeKey: 'k' });
    expect(headers).toHaveBeenCalledTimes(1);
    await flush();
  });

  it('요청한 사람이 아닌 상대의 이벤트는 이 요청의 신호를 적용하지 않는다', async () => {
    headers.mockResolvedValue(new Headers({ 'sec-gpc': '1' }));
    trackServer('other', EVENT, { dedupeKey: 'k', requestSignal: false });
    await flush();
    expect(headers).not.toHaveBeenCalled();
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('요청 밖이라 헤더를 읽을 수 없으면 신호가 없는 것으로 본다', async () => {
    headers.mockImplementation(() => {
      throw new Error('outside request scope');
    });
    trackServer('user-1', EVENT, { dedupeKey: 'k' });
    await flush();
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('PostHog EU에 위치 조회 없이, 재시도 없이 짧게 기다리고 바로 보낸다', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
    trackServer('user-1', EVENT, { dedupeKey: 'k' });
    await flush();
    vi.unstubAllEnvs();
    expect(m.PostHog).toHaveBeenCalledWith('phc_test', {
      host: 'https://eu.i.posthog.com',
      flushAt: 1,
      flushInterval: 0,
      disableGeoip: true,
      fetchRetryCount: 0,
      requestTimeout: 3000,
    });
    expect(shutdown).toHaveBeenCalledWith(3000);
  });
});
