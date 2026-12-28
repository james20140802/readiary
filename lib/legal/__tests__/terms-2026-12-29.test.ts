import { describe, expect, it } from 'vitest';
import { TERMS_OF_SERVICE, VERCEL_ANALYTICS_PRIVACY_EFFECTIVE } from '@/lib/legal/texts';
import { TERMS_2026_12_22, TERMS_2026_12_29 } from '@/lib/legal/archive';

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

  it('앞선 개정판이 시행된 날 공고하고, 공고 7일 뒤 시행했다(약관 제10조) — 지난 판 /terms/2026-12-29', () => {
    expect(kstMidnight('2026년 12월 29일') - kstMidnight(VERCEL_ANALYTICS_PRIVACY_EFFECTIVE)).toBe(
      7 * DAY
    );
    expect(TERMS_2026_12_29).toContain(
      '2026년 12월 29일부터 적용됩니다. (최초 시행 2025년 7월 25일, 이번 개정 공고 2026년 12월 22일)'
    );
    expect(TERMS_2026_12_29).not.toMatch(/\$\{(?!CONTACT)/);
    // 1월 12일 판은 연락처만 바뀌므로 제5·6조 문구는 지난 판과 같다
    expect(termsArticle(TERMS_OF_SERVICE, 5)).toBe(termsArticle(TERMS_2026_12_29, 5));
    expect(termsArticle(TERMS_OF_SERVICE, 6)).toBe(termsArticle(TERMS_2026_12_29, 6));
  });

  it('지난 판(12월 22일 시행)에는 옛 제5조 2항이 그대로 남는다', () => {
    expect(termsArticle(TERMS_2026_12_22, 5)).toContain('사전 통보 없이');
  });
});
