import type { BookSentenceSource } from './types';

export interface SlipCandidate {
  id: string;
  quote: string | null;
  note: string | null;
}

const hasQuote = (entry: SlipCandidate) => !!entry.quote && /\S/.test(entry.quote);

/** 간지에 놓을 기록: entryId의 기록(문장이 있을 때), 아니면 newest[0], 목록이 비면 null */
export function slipEntry<T extends SlipCandidate>(
  newest: T[],
  entryId: string | null | undefined
): T | null {
  if (entryId) {
    const chosen = newest.find((entry) => entry.id === entryId);
    if (chosen && hasQuote(chosen)) return chosen;
  }
  return newest[0] ?? null;
}

export function bookFallbackNotice(fallback: 'other' | 'none' | null): string | null {
  if (fallback === 'other') return '나만 보여요 · 친구에게는 다른 문장이 보여요';
  if (fallback === 'none') return '나만 보여요';
  return null;
}

/** 고르기 상태의 지금 문장 옆 글 */
export function sourceLabel(source: BookSentenceSource | null): string | null {
  if (source === 'picked') return '내가 고른 문장';
  if (source === 'auto') return '자동으로 놓인 문장';
  return null;
}
