import type { DiaryFinishedRow, DiaryYear } from './types';

const YEAR_PATTERN = /^\d{4}$/;
export const MIN_DIARY_YEAR = 1900;
export const MAX_DIARY_YEAR = 2100;

/** URL의 해 조각을 읽는다. 네 자리 숫자이고 1900~2100일 때만 해다. */
export function parseDiaryYear(param: string): number | null {
  if (!YEAR_PATTERN.test(param)) return null;
  const year = Number(param);
  return year >= MIN_DIARY_YEAR && year <= MAX_DIARY_YEAR ? year : null;
}

export function diaryHref(year: number): string {
  return `/profile/diary/${year}`;
}

/**
 * 해 목록에서 이전·다음 해. 목록에 없는 해라도 가장 가까운 이웃을 준다.
 * prev는 year보다 이른 해 중 가장 늦은 해, next는 year보다 늦은 해 중 가장 이른 해다.
 */
export function diaryNeighbors(
  years: number[],
  year: number
): { prev: number | null; next: number | null } {
  let prev: number | null = null;
  let next: number | null = null;
  for (const y of years) {
    if (y < year && (prev === null || y > prev)) prev = y;
    if (y > year && (next === null || y < next)) next = y;
  }
  return { prev, next };
}

/**
 * 연표 여백의 달·날 표시. 달은 앞줄과 달라질 때만 적는다(같은 달이 이어지면 날만).
 * 날짜가 없는 옛 책은 날이 null이다.
 */
export function timelineMarks(
  rows: Pick<DiaryFinishedRow, 'finishedOn' | 'month'>[]
): { month: string | null; day: string | null }[] {
  let prev: number | null = null;
  return rows.map((row) => {
    const month = row.month === prev ? null : `${row.month}월`;
    prev = row.month;
    const day = row.finishedOn ? `${Number(row.finishedOn.split('-')[2])}일` : null;
    return { month, day };
  });
}

/** 맨 위 숫자 한 줄. 0인 쪽은 적지 않는다("책 0권"으로 읽히지 않게). 둘 다 0이면 빈 글이다. */
export function diarySummary(d: Pick<DiaryYear, 'bookCount' | 'sentenceCount'>): string {
  const parts: string[] = [];
  if (d.bookCount > 0) parts.push(`책 ${d.bookCount}권`);
  if (d.sentenceCount > 0) parts.push(`문장 ${d.sentenceCount}개`);
  return parts.join(', ');
}

/** 읽은 책 줄의 제목. today는 KST 'YYYY-MM-DD'다. */
export function readingHeading(year: number, today: string): string {
  return year === Number(today.slice(0, 4)) ? '읽고 있는 책' : '이 해에 읽던 책';
}

/** 완독한 책도 읽은 책도 없으면 빈 해다. */
export function isEmptyDiary(d: DiaryYear): boolean {
  return d.finished.length === 0 && d.reading.length === 0;
}
