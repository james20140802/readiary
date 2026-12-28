import { describe, expect, it } from 'vitest';
import {
  ANALYTICS_EFFECTIVE_AT,
  ANALYTICS_PRIVACY_EFFECTIVE,
  DB_BACKUP_PRIVACY_ANNOUNCED,
  DB_BACKUP_PRIVACY_EFFECTIVE,
  DB_BACKUP_START_AT,
  ERROR_TRACKING_PRIVACY_EFFECTIVE,
  PRIVACY_EFFECTIVE,
  PRIVACY_NOTICE_ANNOUNCED,
  PRIVACY_NOTICE_REVISION,
  PRIVACY_POLICY,
  TERMS_REVISION,
} from '@/lib/legal/texts';
import { PRIVACY_2026_12_29 } from '@/lib/legal/archive';
import {
  CURRENT_SUPPORT_EMAIL,
  READIARY_SUPPORT_EMAIL,
  READIARY_SUPPORT_EMAIL_FROM,
  SUPPORT_EMAIL_PLACEHOLDER,
  describeSupportContact,
  supportEmailAt,
} from '@/lib/legal/contact';
import { ERROR_TRACKING_EFFECTIVE_AT } from '@/lib/analytics/config';
import { privacyRevisionVisible } from '@/lib/legal/revision';
import { REPORT_FORM_OPENS_AT } from '@/lib/legal/copyrightReport';

const DAY = 86_400_000;

function article(text: string, n: number): string {
  return text.split(`제${n}조 (`)[1].split(`제${n + 1}조 (`)[0];
}

function kstMidnight(label: string): number {
  const [, y, m, d] = label.match(/(\d+)년 (\d+)월 (\d+)일/)!;
  return Date.parse(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T00:00:00+09:00`);
}

describe('처리방침 개정(2026-12-29 공고, 2027-01-05 시행) — 날짜(방침 제11조)', () => {
  it('문의 주소·요청 횟수는 공고 7일 뒤, 오류 기록은 공고 30일 뒤 시행한다', () => {
    expect(PRIVACY_NOTICE_ANNOUNCED).toBe('2026년 12월 29일');
    expect(PRIVACY_EFFECTIVE).toBe('2027년 1월 5일');
    expect(ERROR_TRACKING_PRIVACY_EFFECTIVE).toBe('2027년 1월 28일');
    expect(kstMidnight(PRIVACY_EFFECTIVE) - kstMidnight(PRIVACY_NOTICE_ANNOUNCED)).toBe(7 * DAY);
    expect(
      kstMidnight(ERROR_TRACKING_PRIVACY_EFFECTIVE) - kstMidnight(PRIVACY_NOTICE_ANNOUNCED)
    ).toBe(30 * DAY);
  });

  it('코드의 시각이 한글 시행일 0시(KST)와 같다', () => {
    expect(Date.parse(READIARY_SUPPORT_EMAIL_FROM)).toBe(kstMidnight(PRIVACY_EFFECTIVE));
    expect(Date.parse(ERROR_TRACKING_EFFECTIVE_AT)).toBe(
      kstMidnight(ERROR_TRACKING_PRIVACY_EFFECTIVE)
    );
  });

  it('백업(PR #201)과 같은 날 공고하고, 백업도 이 판과 같은 날 시행한다', () => {
    expect(PRIVACY_NOTICE_ANNOUNCED).toBe(DB_BACKUP_PRIVACY_ANNOUNCED);
    expect(PRIVACY_EFFECTIVE).toBe(DB_BACKUP_PRIVACY_EFFECTIVE);
    // 비공개 백업 저장소가 글자 그대로 대조하는 줄 — 이 개정으로 바뀌지 않는다
    expect(DB_BACKUP_START_AT).toBe('2027-01-05T00:00:00+09:00');
  });

  it('지금 시행일을 따라 밀리면 안 되는 시각은 그대로다(신고 폼 12월 29일, 이용 분석 1월 14일)', () => {
    expect(REPORT_FORM_OPENS_AT).toBe('2026-12-29T00:00:00+09:00');
    expect(ANALYTICS_PRIVACY_EFFECTIVE).toBe('2027년 1월 14일');
    expect(ANALYTICS_EFFECTIVE_AT).toBe('2027-01-14T00:00:00+09:00');
  });

  it('부칙이 이번 공고일·시행일, 백업과 오류 기록 시행일을 밝히고, 아직 시행 전인 이용 분석 줄을 남긴다', () => {
    const tail = PRIVACY_POLICY.split('부칙\n')[1];
    expect(tail).toContain(
      `${PRIVACY_NOTICE_ANNOUNCED} 공고하며 ${PRIVACY_EFFECTIVE}부터 시행합니다`
    );
    expect(tail).toContain(
      `${PRIVACY_NOTICE_ANNOUNCED} 공고하며 ${ERROR_TRACKING_PRIVACY_EFFECTIVE}부터 시행합니다. 그 전에는 오류 기록을 PostHog로 보내지 않습니다.`
    );
    expect(tail).toContain(`${ANALYTICS_PRIVACY_EFFECTIVE}부터 시행합니다`);
    // 백업 부분은 같은 날 공고·시행하지만 부칙에 따로 남긴다(PR #201과 같은 글자)
    expect(tail).toContain(
      `데이터베이스 백업에 관한 내용(제3조 제1항의 데이터베이스 백업 사본 부분, 제5조 제9호와 같은 조의 이전 거부 문단 중 9호 부분)은 ${DB_BACKUP_PRIVACY_ANNOUNCED} 공고하며 ${DB_BACKUP_PRIVACY_EFFECTIVE}부터 시행합니다. 그 전에는 이 백업을 만들지 않습니다.`
    );
    expect(PRIVACY_POLICY).not.toContain('${');
  });

  it('/privacy 개정 안내에 백업 항목이 공고일·시행일과 함께 실린다', () => {
    const line = PRIVACY_NOTICE_REVISION.changes.find((c) => c.includes('제5조 제9호'))!;
    expect(line).toContain(`${DB_BACKUP_PRIVACY_EFFECTIVE}부터`);
    expect(line).toContain(`${DB_BACKUP_PRIVACY_ANNOUNCED} 공고`);
    expect(PRIVACY_NOTICE_REVISION.id).toBe('2026-12-29');
  });

  it('/privacy 개정 안내는 오류 기록 시행일 하루가 끝날 때까지 보인다', () => {
    expect(Date.parse(PRIVACY_NOTICE_REVISION.noticeUntil)).toBe(
      kstMidnight(ERROR_TRACKING_PRIVACY_EFFECTIVE) + DAY
    );
    expect(privacyRevisionVisible(Date.parse('2027-01-28T23:59:00+09:00'))).toBe(true);
    expect(privacyRevisionVisible(Date.parse('2027-01-29T00:00:00+09:00'))).toBe(false);
    expect(PRIVACY_NOTICE_REVISION.changes.join(' ')).toContain(ANALYTICS_PRIVACY_EFFECTIVE);
  });

  it('지난 판(12월 29일 시행)에는 이번에 더한 내용이 없다', () => {
    expect(PRIVACY_2026_12_29).not.toContain('오류 기록');
    expect(PRIVACY_2026_12_29).not.toContain('요청 횟수');
    expect(PRIVACY_2026_12_29).toContain('9. GitHub, Inc.(미국');
  });
});

describe('문의 이메일을 Readiary 전용 주소로 바꾼다(제10조)', () => {
  const from = Date.parse(READIARY_SUPPORT_EMAIL_FROM);

  it('시행일 전에는 지금 주소, 시행일 0시부터 전용 주소를 쓴다', () => {
    expect(supportEmailAt(from - 1, 'now@example.com', 'new@example.com')).toBe('now@example.com');
    expect(supportEmailAt(from, 'now@example.com', 'new@example.com')).toBe('new@example.com');
  });

  it('전용 주소가 비어 있으면 시행일 뒤에도 지금 주소를 쓴다', () => {
    expect(supportEmailAt(from + DAY, 'now@example.com', null)).toBe('now@example.com');
  });

  it('개정 안내는 바뀌는 날, 새 주소, 그때까지 받는 지금 주소를 함께 알린다', () => {
    const line = PRIVACY_NOTICE_REVISION.changes.find((c) => c.includes('제10조'))!;
    expect(line).toContain(`${PRIVACY_EFFECTIVE}부터`);
    expect(line).toContain(READIARY_SUPPORT_EMAIL ?? SUPPORT_EMAIL_PLACEHOLDER);
    expect(line).toContain(describeSupportContact(CURRENT_SUPPORT_EMAIL));
  });

  it('제10조 연락처는 문의 주소 자리를 그대로 쓴다', () => {
    expect(article(PRIVACY_POLICY, 10)).toContain('- 연락처: ');
  });

  // lib/legal/contact.ts의 READIARY_SUPPORT_EMAIL이 비면 실패한다 — 채울 자리 표시가 공고에 나가지 않게 막는다
  it('머지 전 확인: Readiary 전용 문의 주소를 채웠다(채울 자리 표시가 공고에 나가지 않는다)', () => {
    expect(READIARY_SUPPORT_EMAIL).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    for (const changes of [PRIVACY_NOTICE_REVISION.changes, TERMS_REVISION.changes]) {
      expect(changes.join(' ')).not.toContain(SUPPORT_EMAIL_PLACEHOLDER);
      expect(changes.join(' ')).toContain(`Readiary 전용 주소 ${READIARY_SUPPORT_EMAIL}로 바꿔요`);
    }
  });

  it('2027년 1월 5일 0시(KST) 전에는 지금 주소, 그 시각부터 전용 주소를 쓴다(실제 설정값)', () => {
    const from = Date.parse(READIARY_SUPPORT_EMAIL_FROM);
    expect(supportEmailAt(from - 1, 'now@example.com')).toBe('now@example.com');
    expect(supportEmailAt(Date.parse('2027-01-04T23:59:59+09:00'), 'now@example.com')).toBe(
      'now@example.com'
    );
    expect(supportEmailAt(from, 'now@example.com')).toBe('readiary.support@gmail.com');
  });
});

describe('계정별 요청 횟수(PR 205) — 제1조 제6호, 제3조 제9항', () => {
  it('제1조: 기능별 요청 횟수와 시각 구간을 적고, 검색어·대상은 남기지 않는다고 밝힌다', () => {
    const art1 = article(PRIVACY_POLICY, 1);
    expect(art1).toContain(
      '과도한 이용을 막기 위한 기능별 요청 횟수(책 검색, 친구 찾기, 좋아요·댓글, 문장 토론의 발제·답·답글·신고)와 그 시각 구간'
    );
    expect(art1).toContain('검색어나 누구의 기록·토론에 남겼는지는 남기지 않습니다');
  });

  it('제2조: 이미 밝힌 부정 이용 방지 목적, 계약 이행 근거를 그대로 쓴다', () => {
    const art2 = article(PRIVACY_POLICY, 2);
    expect(art2).toContain('부정 이용 방지');
    expect(art2).toContain('1~3호에 필요한 정보는 「개인정보 보호법」 제15조 제1항 제4호');
  });

  it('제3조: 구간이 끝난 뒤 다음 요청 때, 늦어도 이틀 안에, 탈퇴 때 지운다', () => {
    const art3 = article(PRIVACY_POLICY, 3);
    expect(art3).toContain(
      '9. 과도한 이용을 막기 위한 요청 횟수(제1조 제6호)는 그 시각 구간(10분 또는 하루)이 끝난 뒤 다음 요청 때, 늦어도 이틀 안에 지우며'
    );
    expect(art3).toContain('10. 파기는');
  });
});

describe('오류 기록(PostHog) — 제1조 제6호, 제2조, 제3조 제7항, 제5조 제8호, 제7조', () => {
  it('제1조: 보내는 항목과 지우는 부분을 적는다', () => {
    const art1 = article(PRIVACY_POLICY, 1);
    expect(art1).toContain(
      '- 오류 기록: 화면에서 처리하지 못한 오류가 났을 때 오류의 종류와 메시지'
    );
    expect(art1).toContain('스크립트 파일·함수 이름·줄과 칸 번호');
    expect(art1).toContain('따옴표로 묶인 글, 이메일 주소, 인터넷 주소는 지우고 앞 300자까지만');
  });

  it('제2조: 정당한 이익 근거로 이용 분석과 함께 다룬다', () => {
    expect(article(PRIVACY_POLICY, 2)).toContain(
      '방문 통계, 이용 흐름 분석과 PostHog로 보내는 오류 기록은 같은 법 제15조 제1항 제6호'
    );
  });

  it('제3조·제5조·제7조: 1년 보관, 탈퇴 때 삭제 요청, PostHog 위탁, 같은 끄기', () => {
    expect(article(PRIVACY_POLICY, 3)).toContain(
      '이용 기록(화면 열람·저장 성공 같은 기록)과 오류 기록은'
    );
    expect(article(PRIVACY_POLICY, 3)).toContain('분석 식별자·속성·이용 기록·오류 기록 삭제');
    expect(article(PRIVACY_POLICY, 5)).toContain('서비스 이용 분석과 오류 기록.');
    const art7 = article(PRIVACY_POLICY, 7);
    expect(art7).toContain('이용 기록과 오류 기록을 PostHog로 보냅니다');
    expect(art7).toContain('이용 분석(오류 기록 포함)은 설정 화면의');
    expect(art7).toContain('방문 통계와 이용 분석(오류 기록 포함)을 모두 보내지 않으며');
  });
});
