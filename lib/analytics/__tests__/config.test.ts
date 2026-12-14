import { describe, expect, it } from 'vitest';
import { analyticsActive } from '../config';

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
