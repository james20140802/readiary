import { describe, expect, it } from 'vitest';
import {
  PRIVACY_EFFECTIVE,
  PRIVACY_NOTICE_ANNOUNCED,
  TERMS_EFFECTIVE,
  TERMS_NOTICE_ANNOUNCED,
  TERMS_OF_SERVICE,
  TERMS_REVISION,
} from '@/lib/legal/texts';
import { TERMS_2026_12_29 } from '@/lib/legal/archive';
import {
  CURRENT_SUPPORT_EMAIL,
  READIARY_SUPPORT_EMAIL,
  READIARY_SUPPORT_EMAIL_FROM,
  SUPPORT_EMAIL_PLACEHOLDER,
  describeSupportContact,
} from '@/lib/legal/contact';
import { REPORT_FORM_OPENS_AT } from '@/lib/legal/copyrightReport';
import { termsRevisionVisible } from '@/lib/legal/revision';

const DAY = 86_400_000;

function kstMidnight(label: string): number {
  const [, y, m, d] = label.match(/(\d+)년 (\d+)월 (\d+)일/)!;
  return Date.parse(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T00:00:00+09:00`);
}

describe('약관 개정(2026-12-29 공고, 2027년 1월 5일 시행) — 문의 이메일만 바뀐다', () => {
  it('처리방침과 같은 날 공고하고, 공고 7일 뒤 같은 날 시행한다(약관 제10조)', () => {
    expect(TERMS_NOTICE_ANNOUNCED).toBe('2026년 12월 29일');
    expect(TERMS_EFFECTIVE).toBe('2027년 1월 5일');
    expect(TERMS_NOTICE_ANNOUNCED).toBe(PRIVACY_NOTICE_ANNOUNCED);
    expect(TERMS_EFFECTIVE).toBe(PRIVACY_EFFECTIVE);
    expect(kstMidnight(TERMS_EFFECTIVE) - kstMidnight(TERMS_NOTICE_ANNOUNCED)).toBe(7 * DAY);
    expect(Date.parse(READIARY_SUPPORT_EMAIL_FROM)).toBe(kstMidnight(TERMS_EFFECTIVE));
  });

  it('부칙이 새 시행일과 공고일을 밝힌다', () => {
    expect(TERMS_OF_SERVICE).toContain(
      `본 약관은 ${TERMS_EFFECTIVE}부터 적용됩니다. (최초 시행 2025년 7월 25일, 이번 개정 공고 ${TERMS_NOTICE_ANNOUNCED})`
    );
    expect(TERMS_OF_SERVICE).not.toContain('${');
  });

  it('부칙 말고는 지난 판(12월 29일 시행)과 글자가 같다 — 바뀌는 것은 연락처 값뿐이다', () => {
    const body = (text: string) => text.split('\n부칙\n')[0];
    expect(body(TERMS_OF_SERVICE)).toBe(
      body(TERMS_2026_12_29).replaceAll('${CONTACT}', describeSupportContact())
    );
  });

  it('개정 안내는 연락처가 쓰이는 세 곳, 바뀌는 날, 새 주소 자리, 지금 주소를 알린다', () => {
    expect(TERMS_REVISION.announced).toBe(TERMS_NOTICE_ANNOUNCED);
    expect(TERMS_REVISION.effective).toBe(TERMS_EFFECTIVE);
    expect(TERMS_REVISION.id).toBe('2026-12-29');
    expect(TERMS_REVISION.changes).toHaveLength(1);
    const [line] = TERMS_REVISION.changes;
    for (const part of ['제5조 제2항', '제5조 제3항', '제8조 제1항', `${TERMS_EFFECTIVE}부터`]) {
      expect(line).toContain(part);
    }
    expect(line).toContain(READIARY_SUPPORT_EMAIL ?? SUPPORT_EMAIL_PLACEHOLDER);
    expect(line).toContain(describeSupportContact(CURRENT_SUPPORT_EMAIL));
  });

  it('/terms 개정 안내는 시행일 하루가 끝날 때까지만 보인다', () => {
    expect(Date.parse(TERMS_REVISION.noticeUntil)).toBe(kstMidnight(TERMS_EFFECTIVE) + DAY);
    expect(termsRevisionVisible(Date.parse('2026-12-29T09:00:00+09:00'))).toBe(true);
    expect(termsRevisionVisible(Date.parse('2027-01-05T23:59:00+09:00'))).toBe(true);
    expect(termsRevisionVisible(Date.parse('2027-01-06T00:00:00+09:00'))).toBe(false);
  });

  it('지금 약관 시행일을 따라 밀리면 안 되는 시각은 그대로다(신고 폼 12월 29일)', () => {
    expect(REPORT_FORM_OPENS_AT).toBe('2026-12-29T00:00:00+09:00');
  });
});
