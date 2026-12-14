import { describe, expect, it } from 'vitest';
import { privacyRevisionVisible } from '@/lib/legal/revision';

describe('privacyRevisionVisible — /privacy의 개정 안내 상자는 PostHog 시행일 하루가 끝날 때까지만', () => {
  const at = (iso: string) => Date.parse(iso);

  it('공고 기간과 시행일 당일에는 보인다', () => {
    expect(privacyRevisionVisible(at('2026-12-15T09:00:00+09:00'))).toBe(true);
    expect(privacyRevisionVisible(at('2027-01-14T23:59:00+09:00'))).toBe(true);
  });

  it('그다음 날 0시(KST)부터는 접는다', () => {
    expect(privacyRevisionVisible(at('2027-01-15T00:00:00+09:00'))).toBe(false);
  });
});
