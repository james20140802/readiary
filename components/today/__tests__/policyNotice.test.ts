import { describe, expect, it } from 'vitest';
import { policyNoticeText, shouldShowPolicyNotice } from '../PolicyNotice';

describe('shouldShowPolicyNotice — 이용 분석 개정 안내는 PostHog 시행일 하루가 끝날 때까지, 닫지 않았을 때만', () => {
  const at = (iso: string) => Date.parse(iso);

  it('공고일과 PostHog 시행일 당일에는 보인다', () => {
    expect(shouldShowPolicyNotice(at('2026-12-15T09:00:00+09:00'), false)).toBe(true);
    expect(shouldShowPolicyNotice(at('2027-01-14T23:59:00+09:00'), false)).toBe(true);
  });

  it('PostHog 시행일 다음 날 0시(KST)부터는 보이지 않는다', () => {
    expect(shouldShowPolicyNotice(at('2027-01-15T00:00:00+09:00'), false)).toBe(false);
  });

  it('이 기기에서 닫았으면 보이지 않는다', () => {
    expect(shouldShowPolicyNotice(at('2026-12-16T09:00:00+09:00'), true)).toBe(false);
  });

  it('약관과 처리방침을 함께 말하고, 두 시행일을 모두 밝힌다', () => {
    expect(policyNoticeText()).toBe(
      '약관과 개인정보처리방침이 12월 22일, 이용 분석 부분은 1월 14일에 바뀌어요.'
    );
  });
});
