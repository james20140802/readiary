import { describe, expect, it, vi } from 'vitest';
import {
  rateLimitFromError,
  rateLimitMessage,
  retryAfterSeconds,
  takeRateLimit,
} from '../rateLimit';
import { rpcFailure } from '@/lib/debate/errors';

describe('rateLimitMessage', () => {
  it('10분 창은 잠시 뒤, 하루 창은 내일을 말한다', () => {
    expect(rateLimitMessage('debate', 'burst')).toBe(
      '짧은 시간에 토론을 너무 많이 열었어요. 10분쯤 뒤에 다시 해 주세요.'
    );
    expect(rateLimitMessage('debate_report', 'daily')).toBe(
      '오늘은 신고를 너무 많이 보냈어요. 내일 다시 해 주세요.'
    );
  });
});

describe('retryAfterSeconds', () => {
  it('10분 창은 600초 경계까지', () => {
    expect(retryAfterSeconds('burst', Date.UTC(2026, 11, 28, 3, 0, 0))).toBe(600);
    expect(retryAfterSeconds('burst', Date.UTC(2026, 11, 28, 3, 9, 30))).toBe(30);
  });

  it('하루 창은 한국 자정까지', () => {
    // 한국 시각 23:00 → 1시간
    expect(retryAfterSeconds('daily', Date.UTC(2026, 11, 28, 14, 0, 0))).toBe(3600);
    // 한국 시각 00:00 직후 → 거의 하루
    expect(retryAfterSeconds('daily', Date.UTC(2026, 11, 28, 15, 0, 1))).toBe(86399);
  });
});

describe('rateLimitFromError', () => {
  it('트리거의 PT429만 알아본다', () => {
    expect(
      rateLimitFromError({
        code: 'PT429',
        message: 'rate_limited',
        details: 'debate_reply',
        hint: 'daily',
      })
    ).toEqual({ action: 'debate_reply', window: 'daily' });
    expect(rateLimitFromError({ code: '42501', message: 'rate_limited' })).toBeNull();
    expect(
      rateLimitFromError({ code: 'PT429', message: 'rate_limited', details: 'unknown' })
    ).toBeNull();
    expect(rateLimitFromError(null)).toBeNull();
  });
});

describe('takeRateLimit', () => {
  it('ok면 막지 않고, burst·daily면 429', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'ok', error: null });
    expect(await takeRateLimit({ rpc }, 'book_search')).toBeNull();
    rpc.mockResolvedValue({ data: 'daily', error: null });
    const res = await takeRateLimit({ rpc }, 'friend_search');
    expect(res?.status).toBe(429);
    expect((await res!.json()).error).toBe(
      '오늘은 친구를 너무 많이 찾았어요. 내일 다시 해 주세요.'
    );
  });

  it('세지 못하면 막지 않는다(기능이 멈추지 않게)', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
    expect(await takeRateLimit({ rpc }, 'book_search')).toBeNull();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('토론 RPC 실패', () => {
  it('발제·답·답글·신고의 횟수 제한은 429와 안내로 바꾼다', async () => {
    const res = rpcFailure(
      { code: 'PT429', message: 'rate_limited', details: 'debate_answer', hint: 'burst' },
      '남기지 못했어요.'
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(await res.json()).toEqual({
      code: 'rate_limited',
      error: '짧은 시간에 답을 너무 많이 남겼어요. 10분쯤 뒤에 다시 해 주세요.',
    });
  });
});
