import { describe, expect, it } from 'vitest';
import { PRIVACY_POLICY } from '@/lib/legal/texts';
import { PRIVACY_2026_12_22, PRIVACY_2026_12_29 } from '@/lib/legal/archive';
import { REPORT_FORM_OPENS_AT, REPORT_FORM_OPENS_LABEL } from '@/lib/legal/copyrightReport';

const DAY = 86_400_000;

function article(text: string, n: number): string {
  return text.split(`제${n}조 (`)[1].split(`제${n + 1}조 (`)[0];
}

function kstMidnight(label: string): number {
  const [, y, m, d] = label.match(/(\d+)년 (\d+)월 (\d+)일/)!;
  return Date.parse(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T00:00:00+09:00`);
}

describe('처리방침 개정(2026-12-22 공고, 12월 29일 시행) — 저작권 침해 신고로 받는 정보', () => {
  it('제1조: 신고인의 이름·전자우편·전화번호와 신고 내용을 항목으로 적는다', () => {
    const art1 = article(PRIVACY_POLICY, 1);
    expect(art1).toContain('8. 저작권 침해 신고를 받을 때 처리하는 정보');
    expect(art1).toContain('신고인의 이름, 전자우편, 전화번호(적은 경우)');
    expect(art1).toContain('/copyright');
  });

  it('제2조: 저작권법 제103조의 절차를 지키기 위한 처리로 밝힌다', () => {
    const art2 = article(PRIVACY_POLICY, 2);
    expect(art2).toContain('7. 저작권 침해 신고 처리');
    expect(art2).toContain('「저작권법」 제103조');
  });

  it('제3조: 신고 폼 안내와 같은 보관 기간(처리 끝난 날부터 1년)을 적는다', () => {
    const art3 = article(PRIVACY_POLICY, 3);
    expect(art3).toContain('처리(재개 요구 기간과 재개 절차를 포함)가 끝난 날부터 1년');
    // 2026년 12월 29일 공고판(1월 5일 시행)에서 요청 횟수(제9항)가 들어와 파기는 제10항이 됐다
    expect(art3).toContain('10. 파기는');
    expect(article(PRIVACY_2026_12_29, 3)).toContain('9. 파기는');
  });

  it('제4조: 콘텐츠를 올린 회원에게 신고서 사본을 보낸다는 것을 적는다', () => {
    expect(article(PRIVACY_POLICY, 4)).toContain('신고서 사본(신고인의 이름·연락처와 신고 내용)');
  });

  it('제5조: 신고 내용은 Supabase 데이터베이스에 두고, 메일(Resend)로는 보내지 않는다', () => {
    const art5 = article(PRIVACY_POLICY, 5);
    expect(art5).toContain('이용자 정보 전부와 저작권 침해 신고 내용(제1조 제8호)');
    expect(art5).not.toContain('신고 내용(제1조 제8호)도');
    expect(article(PRIVACY_POLICY, 3)).toContain('알림 메일에는 건수만 적고');
  });

  it('약관과 같은 날 공고하고, 공고 7일 뒤 시행했다(방침 제11조) — 지난 판 /privacy/2026-12-29', () => {
    expect(kstMidnight('2026년 12월 29일') - kstMidnight('2026년 12월 22일')).toBe(7 * DAY);
    expect(PRIVACY_2026_12_29).toContain(
      '2026년 12월 22일 공고하며 2026년 12월 29일부터 시행합니다'
    );
    expect(PRIVACY_2026_12_29).toContain('8. 저작권 침해 신고를 받을 때 처리하는 정보');
    expect(PRIVACY_2026_12_29).not.toMatch(/\$\{(?!CONTACT)/);
    expect(PRIVACY_POLICY).not.toContain('${');
  });

  it('지난 판(12월 22일 시행)에는 신고 항목이 없고 글자가 다 풀려 있다', () => {
    expect(PRIVACY_2026_12_22).not.toContain('저작권 침해 신고');
    expect(PRIVACY_2026_12_22).toContain(
      '2026년 12월 15일 공고하며 2026년 12월 22일부터 시행합니다'
    );
    expect(PRIVACY_2026_12_22).not.toMatch(/\$\{(?!CONTACT)/);
  });

  it('신고 폼은 이 개정판이 시행된 날(12월 29일) 0시(KST)에 연다 — 1월 5일 개정판 시행일로 밀리지 않는다', () => {
    expect(REPORT_FORM_OPENS_LABEL).toBe('2026년 12월 29일');
    expect(Date.parse(REPORT_FORM_OPENS_AT)).toBe(kstMidnight('2026년 12월 29일'));
    expect(PRIVACY_2026_12_29).toContain(`${REPORT_FORM_OPENS_LABEL}부터 시행합니다`);
  });
});
