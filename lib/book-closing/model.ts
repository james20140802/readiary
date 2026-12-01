import { toKSTDateString } from '@/lib/dates';
import type { BookClosing, BookClosingText } from './types';

export const CLOSING_MAX = 10000;

/** 보여 줄 글 — 완독한 책일 때만. 아니면 null */
export function shownClosing(
  closing: BookClosing | null | undefined,
  isFinished: boolean
): BookClosingText | null {
  if (!isFinished) return null;
  return closing?.closing ?? null;
}

/** 본인 글의 나만 보기 여부(친구 응답이면 false) */
export function isOwnPrivate(closing: BookClosing | null | undefined): boolean {
  return closing?.mode === 'own' && closing.closing?.isPrivate === true;
}

/** ISO 시각 → KST 날짜 'YYYY-MM-DD' */
export function closingDate(createdAt: string): string {
  return toKSTDateString(new Date(createdAt));
}
