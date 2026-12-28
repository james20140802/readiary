import { PRIVACY_NOTICE_REVISION, TERMS_REVISION } from './texts';

/**
 * /privacy 위의 개정 안내 상자를 보일지 — 2026년 12월 29일 공고한 판의 오류 기록 시행일(1월 28일) 하루가 끝날 때까지.
 * 그 뒤에는 본문만 남기고 지난 판은 본문 아래 링크 없이 /privacy/2026-12-29 주소로 남는다.
 */
export function privacyRevisionVisible(now: number = Date.now()): boolean {
  return now < Date.parse(PRIVACY_NOTICE_REVISION.noticeUntil);
}

/** /terms 위의 개정 안내 상자를 보일지 — 약관 시행일 하루가 끝날 때까지 */
export function termsRevisionVisible(now: number = Date.now()): boolean {
  return now < Date.parse(TERMS_REVISION.noticeUntil);
}
