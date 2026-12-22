import { describe, expect, it } from 'vitest';
import {
  TERMS_EFFECTIVE,
  TERMS_NOTICE_ANNOUNCED,
  TERMS_OF_SERVICE,
  TERMS_REVISION,
  VERCEL_ANALYTICS_PRIVACY_EFFECTIVE,
} from '@/lib/legal/texts';
import { TERMS_2026_12_22 } from '@/lib/legal/archive';
import { termsRevisionVisible } from '@/lib/legal/revision';

const DAY = 86_400_000;

function termsArticle(text: string, n: number): string {
  return text.split(`제${n}조 (`)[1].split(`제${n + 1}조 (`)[0];
}

function kstMidnight(label: string): number {
  const [, y, m, d] = label.match(/(\d+)년 (\d+)월 (\d+)일/)!;
  return Date.parse(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T00:00:00+09:00`);
}

describe('약관 개정(2026-12-22 공고, 12월 29일 시행) — 제재 전 통지와 저작권 신고 절차', () => {
  it('제5조 2항: "사전 통보 없이"를 없애고 미리 알리며 이의를 받는다', () => {
    const art5 = termsArticle(TERMS_OF_SERVICE, 5);
    expect(art5).not.toContain('사전 통보 없이');
    expect(art5).toContain('조치하기 전에');
    expect(art5).toContain('7일 안에');
    expect(art5).toContain('이의를 제기할 수 있습니다');
    expect(art5).toContain('긴급한 경우에는 먼저 조치한 뒤 지체 없이 알리며');
  });

  it('제6조: 저작권 침해 신고 안내(/copyright)의 절차와 재개 요구를 적는다', () => {
    const art6 = termsArticle(TERMS_OF_SERVICE, 6);
    expect(art6).toContain('/copyright');
    expect(art6).toContain('다시 보이게 해 달라고 요구할 수 있습니다');
  });

  it('앞선 개정판이 시행된 날 공고하고, 공고 7일 뒤 시행한다(약관 제10조)', () => {
    expect(TERMS_NOTICE_ANNOUNCED).toBe(VERCEL_ANALYTICS_PRIVACY_EFFECTIVE);
    expect(kstMidnight(TERMS_EFFECTIVE) - kstMidnight(TERMS_NOTICE_ANNOUNCED)).toBe(7 * DAY);
    expect(TERMS_OF_SERVICE).toContain(`${TERMS_EFFECTIVE}부터 적용됩니다`);
    expect(TERMS_OF_SERVICE).toContain(`이번 개정 공고 ${TERMS_NOTICE_ANNOUNCED}`);
  });

  it('지난 판(12월 22일 시행)에는 옛 제5조 2항이 그대로 남는다', () => {
    expect(termsArticle(TERMS_2026_12_22, 5)).toContain('사전 통보 없이');
  });

  it('/terms 개정 안내는 시행일 하루가 끝날 때까지만 보인다', () => {
    expect(TERMS_REVISION.announced).toBe(TERMS_NOTICE_ANNOUNCED);
    expect(TERMS_REVISION.effective).toBe(TERMS_EFFECTIVE);
    expect(Date.parse(TERMS_REVISION.noticeUntil)).toBe(kstMidnight(TERMS_EFFECTIVE) + DAY);
    expect(termsRevisionVisible(Date.parse('2026-12-29T23:59:00+09:00'))).toBe(true);
    expect(termsRevisionVisible(Date.parse('2026-12-30T00:00:00+09:00'))).toBe(false);
  });
});
