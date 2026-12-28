import { describe, expect, it } from 'vitest';
import { ERROR_TRACKING_EFFECTIVE_AT, analyticsActive, errorTrackingActive } from '../config';

const ON = {
  VERCEL_ENV: 'production',
  NEXT_PUBLIC_POSTHOG_KEY: 'k',
  ANALYTICS_EFFECTIVE_AT: '2027-01-13T00:00:00+09:00',
};
const AFTER = Date.parse('2027-01-13T00:00:00+09:00');

describe('analyticsActive — 프로덕션·키·시행일이 모두 맞을 때만 켠다', () => {
  it('셋이 모두 맞으면 켠다', () => {
    expect(analyticsActive(ON, AFTER)).toBe(true);
  });

  it('프리뷰·개발에서는 끈다', () => {
    expect(analyticsActive({ ...ON, VERCEL_ENV: 'preview' }, AFTER)).toBe(false);
    expect(analyticsActive({ ...ON, VERCEL_ENV: undefined }, AFTER)).toBe(false);
  });

  it('키가 없으면 끈다', () => {
    expect(analyticsActive({ ...ON, NEXT_PUBLIC_POSTHOG_KEY: '' }, AFTER)).toBe(false);
  });

  it('시행일 전이거나 시행일이 잘못되면 끈다', () => {
    expect(analyticsActive(ON, AFTER - 1)).toBe(false);
    expect(analyticsActive({ ...ON, ANALYTICS_EFFECTIVE_AT: 'garbage' }, AFTER)).toBe(false);
    expect(analyticsActive({ ...ON, ANALYTICS_EFFECTIVE_AT: undefined }, AFTER)).toBe(false);
  });
});

describe('errorTrackingActive — 오류 기록은 처리방침의 오류 기록 시행일(2027-01-28 KST)부터만', () => {
  const at = Date.parse(ERROR_TRACKING_EFFECTIVE_AT);

  it('시행 시각은 2027년 1월 28일 0시(KST)다', () => {
    expect(ERROR_TRACKING_EFFECTIVE_AT).toBe('2027-01-28T00:00:00+09:00');
  });

  it('시행 시각 전에는 끄고, 그 시각부터 켠다', () => {
    expect(errorTrackingActive(at - 1)).toBe(false);
    expect(errorTrackingActive(Date.parse('2027-01-14T00:00:00+09:00'))).toBe(false);
    expect(errorTrackingActive(at)).toBe(true);
  });
});
