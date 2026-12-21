/**
 * 발췌집 이미지 내보내기의 문장 수 제한 — 한 책의 문장을 너무 많이 모아 앱 밖으로 내보내지 않게 한다.
 *
 * 저작권법 제28조의 인용은 분량이 정당한 범위 안이어야 한다. 한 권의 문장을 통째로 모은 이미지가
 * SNS에 올라가면 그 범위를 넘는다고 볼 여지가 커서, 이미지에 담는 문장을 책마다 정한 수까지로 묶는다.
 * 앱 안에서 발췌집을 읽는 화면은 그대로 둔다(본인과 친구만 본다).
 *
 * 기본 5문장. `NEXT_PUBLIC_EXCERPT_EXPORT_MAX_PER_BOOK`으로 바꿀 수 있다(빌드할 때 들어가므로 바꾸면 다시 배포).
 */

export const DEFAULT_EXCERPT_EXPORT_MAX_PER_BOOK = 5;

/** 운영 값을 읽는다 — 양의 정수가 아니면 기본값을 쓴다 */
export function excerptExportLimit(
  raw: string | undefined = process.env.NEXT_PUBLIC_EXCERPT_EXPORT_MAX_PER_BOOK
): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_EXCERPT_EXPORT_MAX_PER_BOOK;
}

export interface LimitQuote {
  id: string;
  /** 달의 발췌집처럼 여러 책을 묶을 때의 책 이름. 없으면 발췌집의 책 하나로 본다 */
  bookTitle?: string;
  /** 책을 가르는 값(책 id). 제목이 같은 다른 책을 따로 세려고 쓴다. 없으면 책 이름으로 가른다 */
  bookKey?: string;
}

const bookOf = (quote: LimitQuote, fallback: string) =>
  quote.bookKey ?? quote.bookTitle ?? fallback;

/** 한 책이라도 제한을 넘는가 — 넘지 않으면 고를 필요 없이 전부 내보낸다 */
export function exceedsExportLimit(
  quotes: readonly LimitQuote[],
  limit: number,
  fallbackBook: string
): boolean {
  const counts = new Map<string, number>();
  for (const q of quotes) {
    const book = bookOf(q, fallbackBook);
    const next = (counts.get(book) ?? 0) + 1;
    if (next > limit) return true;
    counts.set(book, next);
  }
  return false;
}

/** 처음 고른 상태 — 책마다 앞에서부터 제한 수만큼 */
export function initialExportSelection(
  quotes: readonly LimitQuote[],
  limit: number,
  fallbackBook: string
): string[] {
  const counts = new Map<string, number>();
  const picked: string[] = [];
  for (const q of quotes) {
    const book = bookOf(q, fallbackBook);
    const count = counts.get(book) ?? 0;
    if (count < limit) {
      picked.push(q.id);
      counts.set(book, count + 1);
    }
  }
  return picked;
}

/** 이 문장을 더 고를 수 있는가 — 같은 책에서 이미 제한 수만큼 골랐으면 못 고른다 */
export function canAddToExport(
  quotes: readonly LimitQuote[],
  selected: ReadonlySet<string>,
  id: string,
  limit: number,
  fallbackBook: string
): boolean {
  const target = quotes.find((q) => q.id === id);
  if (!target) return false;
  const book = bookOf(target, fallbackBook);
  const already = quotes.filter((q) => selected.has(q.id) && bookOf(q, fallbackBook) === book);
  return already.length < limit;
}
