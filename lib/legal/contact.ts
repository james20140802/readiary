/**
 * 이용자 문의·개인정보 관련 요청을 받는 이메일. Google OAuth 브랜딩의 "사용자 지원 이메일"과
 * 같은 주소를 쓰는 것이 원칙이다(동의 화면과 방침의 연락처가 어긋나면 검토에서 걸린다).
 *
 * 지금 주소는 env로 받는다. 2026년 12월 29일 공고한 처리방침·약관 개정으로 2027년 1월 5일 0시(KST)부터
 * Readiary 전용 주소(`READIARY_SUPPORT_EMAIL`)로 바꾼다. 그 전에는 지금 주소만 보인다.
 * 비어 있으면 화면은 mailto 링크를 그리지 않고 "준비 중"으로 표시한다.
 */

/** 시행일 전까지 받는 지금 주소 — 운영 환경변수 `NEXT_PUBLIC_SUPPORT_EMAIL` */
export const CURRENT_SUPPORT_EMAIL: string | null = (() => {
  const raw = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();
  return raw ? raw : null;
})();

/**
 * Readiary 전용 문의 주소 — 2026-12-28 운영자가 정했다. `READIARY_SUPPORT_EMAIL_FROM`(2027년 1월 5일 0시 KST)부터 쓴다.
 * 비우면 개정 안내에 채울 자리 표시가 나가므로 비우지 않는다
 * (lib/legal/__tests__/privacy-2027-01-05.test.ts의 "머지 전 확인" 테스트가 막는다).
 */
export const READIARY_SUPPORT_EMAIL: string | null = 'readiary.support@gmail.com';

/** 전용 주소가 비었을 때 개정 안내에 나갈 채울 자리 표시 — 지금은 쓰이지 않는다 */
export const SUPPORT_EMAIL_PLACEHOLDER = '〔Readiary 전용 주소 — 정하면 채움〕';

/** 전용 주소로 바꾸는 시각 — 처리방침·약관 개정판 시행일(lib/legal/texts.ts `PRIVACY_EFFECTIVE`·`TERMS_EFFECTIVE`) 0시, KST */
export const READIARY_SUPPORT_EMAIL_FROM = '2027-01-05T00:00:00+09:00';

/** 그 시각의 문의 주소 — 시행 전이거나 전용 주소가 비어 있으면 지금 주소 */
export function supportEmailAt(
  now: number,
  current: string | null = CURRENT_SUPPORT_EMAIL,
  next: string | null = READIARY_SUPPORT_EMAIL
): string | null {
  return next && now >= Date.parse(READIARY_SUPPORT_EMAIL_FROM) ? next : current;
}

/**
 * 화면·메일에 쓰는 문의 주소. 모듈을 불러올 때(정적 화면은 빌드할 때) 한 번 정한다 —
 * 그래서 1월 5일 0시(KST) 이후 한 번 다시 배포해야 정적 화면(/privacy, /terms 등)에 새 주소가 실린다.
 */
export const SUPPORT_EMAIL: string | null = supportEmailAt(Date.now());

/** 방침 본문에 끼워 넣을 연락처 문구 */
export function describeSupportContact(email: string | null = SUPPORT_EMAIL): string {
  return email ? `이메일 ${email}` : '서비스 문의 이메일(준비 중)';
}
