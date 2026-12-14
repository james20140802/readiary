import { describe, expect, it } from 'vitest';
import {
  PRIVACY_POLICY,
  TERMS_EFFECTIVE,
  TERMS_OF_SERVICE,
  TERMS_REVISION,
  VERCEL_ANALYTICS_EFFECTIVE_AT,
  VERCEL_ANALYTICS_PRIVACY_EFFECTIVE,
  ANALYTICS_PRIVACY_ANNOUNCED,
} from '@/lib/legal/texts';
import { TERMS_2026_12_13 } from '@/lib/legal/archive';
import { termsRevisionVisible } from '@/lib/legal/revision';

const DAY = 86_400_000;

function privacyArticle(n: number): string {
  return PRIVACY_POLICY.split(`제${n}조 (`)[1].split(`제${n + 1}조 (`)[0];
}
function termsArticle(n: number): string {
  return TERMS_OF_SERVICE.split(`제${n}조 (`)[1].split(`제${n + 1}조 (`)[0];
}

describe('처리방침 전체 검토(2026-12-15) — 법정 기재 사항', () => {
  it('개인정보 보호책임자의 성명을 밝힌다(법 제30조 제1항 제6호)', () => {
    expect(privacyArticle(10)).toContain('김상협');
  });

  it('파기 방법을 밝힌다(법 제30조 제1항 제3호의2)', () => {
    expect(privacyArticle(3)).toContain('복구할 수 없도록');
  });
});

describe('처리방침 전체 검토 — 출시된 기능의 처리 항목과 공개 범위', () => {
  it('문장 토론·신고·달의 발췌집·덮으며를 처리 항목에 적는다', () => {
    const art1 = privacyArticle(1);
    expect(art1).toContain('문장 토론');
    expect(art1).toContain('신고');
    expect(art1).toContain('달의 발췌집');
    expect(art1).toContain('덮으며');
  });

  it('토론은 발제자의 친구라면 서로 친구가 아니어도 읽는다고 밝힌다', () => {
    expect(privacyArticle(4)).toContain('서로 친구가 아니어도');
    expect(privacyArticle(4)).toContain('달의 발췌집');
    expect(privacyArticle(4)).toContain('나만 보기');
  });

  it('브라우저에 잠시 두는 작성 중 초안을 밝힌다', () => {
    const art7 = privacyArticle(7);
    expect(art7).toContain('초안');
    expect(art7).toContain('sessionStorage');
  });

  it('추적 방지 신호는 로그인 여부와 상관없이 따른다고 적는다', () => {
    const art7 = privacyArticle(7);
    expect(art7).not.toContain('로그인하기 전에는 브라우저의 추적 방지 신호');
    expect(art7).toContain('로그인 여부와 상관없이');
  });

  it('사진 글자 읽기는 한국 결제 계약 법인(Google Cloud Korea LLC)을 적는다', () => {
    const line = privacyArticle(5)
      .split('\n')
      .find((l) => l.includes('Cloud Vision'));
    expect(line).toContain('Google Cloud Korea LLC');
    expect(line).toContain('Google LLC');
  });
});

describe('약관 개정(2026-12-15 공고, 12월 22일 시행)', () => {
  it('서비스 내용에 출시된 기능을 모두 적는다', () => {
    const art3 = termsArticle(3);
    for (const feature of [
      '문장 토론',
      '달의 발췌집',
      '기록 내보내기',
      '휴대폰 알림',
      '이메일 소식',
      '사진',
    ]) {
      expect(art3).toContain(feature);
    }
  });

  it('콘텐츠 이용 허락 범위에 토론을 볼 수 있는 사람을 넣는다', () => {
    expect(termsArticle(6)).toContain('문장 토론');
  });

  it('공고 7일 뒤(방문 통계와 같은 날) 시행하고 부칙이 공고일을 밝힌다', () => {
    expect(TERMS_EFFECTIVE).toBe(VERCEL_ANALYTICS_PRIVACY_EFFECTIVE);
    expect(TERMS_OF_SERVICE).toContain(`${TERMS_EFFECTIVE}부터 적용됩니다`);
    expect(TERMS_OF_SERVICE).toContain(`이번 개정 공고 ${ANALYTICS_PRIVACY_ANNOUNCED}`);
  });

  it('지난 약관(12월 13일 시행)을 그때 글자 그대로 보존한다', () => {
    expect(TERMS_2026_12_13).toContain('2026년 12월 13일부터 적용됩니다');
    expect(TERMS_2026_12_13).toContain('기록 한 장을 링크로 공유하는 기능');
    expect(TERMS_2026_12_13).not.toContain('${');
  });

  it('/terms 개정 안내는 시행일 하루가 끝날 때까지만 보인다', () => {
    expect(TERMS_REVISION.effective).toBe(TERMS_EFFECTIVE);
    expect(Date.parse(TERMS_REVISION.noticeUntil)).toBe(
      Date.parse(VERCEL_ANALYTICS_EFFECTIVE_AT) + DAY
    );
    expect(termsRevisionVisible(Date.parse('2026-12-22T23:59:00+09:00'))).toBe(true);
    expect(termsRevisionVisible(Date.parse('2026-12-23T00:00:00+09:00'))).toBe(false);
  });
});
