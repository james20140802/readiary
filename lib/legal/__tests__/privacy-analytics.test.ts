import { describe, expect, it } from 'vitest';
import {
  ANALYTICS_EFFECTIVE_AT,
  ANALYTICS_PRIVACY_ANNOUNCED,
  ANALYTICS_PRIVACY_EFFECTIVE,
  PRIVACY_EFFECTIVE,
  PRIVACY_POLICY,
  PRIVACY_REVISION,
  VERCEL_ANALYTICS_EFFECTIVE_AT,
  VERCEL_ANALYTICS_PRIVACY_EFFECTIVE,
} from '@/lib/legal/texts';
import { PRIVACY_2026_12_13, PRIVACY_2026_12_22 } from '@/lib/legal/archive';

const DAY = 86_400_000;

/** '2026년 12월 14일' → 그날 0시(KST)의 epoch ms */
function kstMidnight(korean: string): number {
  const m = korean.match(/^(\d{4})년 (\d{1,2})월 (\d{1,2})일$/);
  if (!m) throw new Error(`날짜 형식이 아니다: ${korean}`);
  const [, y, mo, d] = m;
  return Date.parse(`${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}T00:00:00+09:00`);
}

function article(n: number): string {
  return PRIVACY_POLICY.split(`제${n}조 (`)[1].split(`제${n + 1}조 (`)[0];
}

describe('이용 분석 개정(2026-12-15 공고)', () => {
  it('위탁 목록에 PostHog와 EU 서버를 적는다', () => {
    expect(article(5)).toMatch(/PostHog, Inc\.\(미국[^\n]*이용 분석[^\n]*유럽연합\(독일\)/);
  });

  it('Vercel 항목에 쿠키 없는 방문 통계를 적는다', () => {
    const vercel = article(5)
      .split('\n')
      .find((line) => line.includes('Vercel Inc.'));
    expect(vercel).toContain('방문 통계');
    expect(vercel).toContain('쿠키나 브라우저에 저장하는 식별자 없이');
    expect(PRIVACY_POLICY).not.toContain('쿠키나 식별자 없이');
    expect(vercel).toContain('닉네임');
  });

  it('제7조가 분석 식별자와 거부 방법을 알리고, 광고 추적은 하지 않는다고 밝힌다', () => {
    const art7 = article(7);
    expect(art7).not.toContain('인증 세션 쿠키만 사용합니다');
    expect(art7).toContain('이용 분석 보내지 않기');
    expect(art7).toContain('Global Privacy Control');
    expect(art7).toContain('광고');
  });

  it('수집 항목과 목적, 보관에 이용 분석을 넣고 본문은 보내지 않는다고 밝힌다', () => {
    expect(article(1)).toContain('무작위 분석 식별자');
    expect(article(1)).toContain('기록 본문');
    expect(article(2)).toContain('이용 흐름');
    expect(article(3)).toContain('PostHog');
  });

  it('공고일은 2026년 12월 15일이다', () => {
    expect(ANALYTICS_PRIVACY_ANNOUNCED).toBe('2026년 12월 15일');
  });

  it('방문 통계는 공고 7일 뒤, PostHog는 30일 뒤 KST 자정에 시행한다', () => {
    const announced = kstMidnight(ANALYTICS_PRIVACY_ANNOUNCED);
    expect(kstMidnight(VERCEL_ANALYTICS_PRIVACY_EFFECTIVE)).toBe(announced + 7 * DAY);
    expect(Date.parse(VERCEL_ANALYTICS_EFFECTIVE_AT)).toBe(announced + 7 * DAY);
    expect(kstMidnight(ANALYTICS_PRIVACY_EFFECTIVE)).toBe(announced + 30 * DAY);
    expect(Date.parse(ANALYTICS_EFFECTIVE_AT)).toBe(announced + 30 * DAY);
    expect(VERCEL_ANALYTICS_EFFECTIVE_AT).toMatch(/T00:00:00\+09:00$/);
    expect(ANALYTICS_EFFECTIVE_AT).toMatch(/T00:00:00\+09:00$/);
  });

  it('부칙이 두 시행일을 모두 밝힌다(12월 22일 시행판은 지난 판으로 남는다)', () => {
    expect(PRIVACY_2026_12_22).toContain(
      `${ANALYTICS_PRIVACY_ANNOUNCED} 공고하며 ${VERCEL_ANALYTICS_PRIVACY_EFFECTIVE}부터 시행`
    );
    expect(PRIVACY_2026_12_22).toContain(`${ANALYTICS_PRIVACY_EFFECTIVE}부터 시행`);
    // 그 뒤 개정판도 PostHog 부분의 공고일과 시행일을 그대로 이어 적는다
    expect(PRIVACY_EFFECTIVE).not.toBe(VERCEL_ANALYTICS_PRIVACY_EFFECTIVE);
    expect(PRIVACY_POLICY).toContain(
      `${ANALYTICS_PRIVACY_ANNOUNCED} 공고하였으며 ${ANALYTICS_PRIVACY_EFFECTIVE}부터 시행`
    );
  });

  it('개정 안내는 처리방침만의 것이고 PostHog 시행일 하루가 끝날 때까지 보인다', () => {
    expect(PRIVACY_REVISION.announced).toBe(ANALYTICS_PRIVACY_ANNOUNCED);
    expect(PRIVACY_REVISION.effective).toBe(VERCEL_ANALYTICS_PRIVACY_EFFECTIVE);
    expect(Date.parse(PRIVACY_REVISION.noticeUntil)).toBe(Date.parse(ANALYTICS_EFFECTIVE_AT) + DAY);
    expect(PRIVACY_REVISION.changes.length).toBeGreaterThan(0);
  });

  it('지난 판(12월 13일 시행)을 그때 글자 그대로 보존한다', () => {
    expect(PRIVACY_2026_12_13).toContain('인증 세션 쿠키만 사용합니다');
    expect(PRIVACY_2026_12_13).toContain(
      '2026년 11월 13일 공고하며 2026년 12월 13일부터 시행합니다'
    );
    expect(PRIVACY_2026_12_13).not.toContain('PostHog');
    expect(PRIVACY_2026_12_13).not.toContain('${');
  });

  it('분석은 계약 이행이 아니라 정당한 이익(제15조 제1항 제6호)으로 처리한다고 밝힌다', () => {
    expect(article(2)).toContain('제15조 제1항 제6호');
    expect(article(2)).toContain('제7조의 방법으로 언제든 끌 수');
  });

  it('보관은 이벤트 1년과 탈퇴 때까지 남는 분석 식별자·속성을 나눠 적는다', () => {
    const art3 = article(3);
    expect(art3).toContain('1년이 지나면 지워집니다');
    expect(art3).toContain('분석 식별자와 그에 붙은');
    expect(art3).toContain('탈퇴로 계정을 지울 때');
  });

  it('국외 이전의 근거와 거부 방법·절차·효과를 밝힌다(시행령 제31조 제1항 제2호)', () => {
    const art5 = article(5);
    expect(art5).toContain('제28조의8 제1항 제3호');
    expect(art5).toContain('거부해도');
    expect(art5).toContain('탈퇴를 신청');
  });

  it('PostHog 항목에 연락처, EU 동등성 인정, 미국에서의 조회 가능성을 적는다', () => {
    const line = article(5)
      .split('\n')
      .find((l) => l.includes('PostHog, Inc.'));
    expect(line).toContain('privacy@posthog.com');
    expect(line).toContain('동등한 보호 수준');
    expect(line).toContain('미국에서 조회');
  });

  it('국외 사업자 항목마다 연락처가 있다', () => {
    const lines = article(5)
      .split('\n')
      .filter((l) => /^\d+\. /.test(l) && !l.includes('Kakao'));
    expect(lines.length).toBeGreaterThanOrEqual(7);
    for (const l of lines) expect(l).toContain('연락처');
  });

  it('위탁 사업자는 계약 상대방 법인 이름으로 적는다(각 사 약관·DPA 확인, 2026-12-15)', () => {
    const art5 = article(5);
    expect(art5).toContain('Supabase Pte. Ltd.(싱가포르');
    expect(art5).not.toContain('Supabase, Inc.');
    expect(art5).toContain('Plus Five Five, Inc.(미국, 서비스명 Resend');
    expect(art5).toContain('privacy@resend.com');
    expect(art5).not.toContain('Resend, Inc.');
  });
});
