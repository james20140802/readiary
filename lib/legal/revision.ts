import { PRIVACY_NOTICE_REVISION, TERMS_REVISION } from './texts';

/**
 * /privacy 위의 개정 안내 상자를 보일지 — 오늘 화면 안내와 같은 기간(PostHog 시행일 하루가 끝날 때까지).
 * 그 뒤에는 본문만 남기고 지난 판은 본문 아래 링크 없이 /privacy/2026-12-22 주소로 남는다.
 */
export function privacyRevisionVisible(now: number = Date.now()): boolean {
  return now < Date.parse(PRIVACY_NOTICE_REVISION.noticeUntil);
}

/** /terms 위의 개정 안내 상자를 보일지 — 약관 시행일 하루가 끝날 때까지 */
export function termsRevisionVisible(now: number = Date.now()): boolean {
  return now < Date.parse(TERMS_REVISION.noticeUntil);
}
