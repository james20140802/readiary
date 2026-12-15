/** 기록 꺼내기 '한 달' 고르기 — 기록이나 덮으며가 있는 달 목록을 연도별 열두 칸 달력으로 */

export interface EntryMonth {
  /** 'YYYY-MM' */
  month: string;
  entryCount: number;
  /** 그달(KST)에 처음 남긴 덮으며 수 */
  closingCount: number;
}

export interface MonthCell {
  /** 'YYYY-MM' */
  month: string;
  /** 1~12 */
  m: number;
  entryCount: number;
  closingCount: number;
}

/** 기록도 덮으며도 없는 달 — 칸은 남기고 고를 수 없게 한다 */
export const isEmptyMonth = (m: { entryCount: number; closingCount: number }) =>
  m.entryCount + m.closingCount === 0;

/** '기록 3개 · 덮으며 1편' — 없는 쪽은 빼고, 둘 다 없으면 '기록 없음' */
export function monthCountLabel(m: { entryCount: number; closingCount: number }): string {
  const parts = [
    m.entryCount > 0 ? `기록 ${m.entryCount}개` : null,
    m.closingCount > 0 ? `덮으며 ${m.closingCount}편` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : '기록 없음';
}

export const yearOf = (month: string) => Number(month.slice(0, 4));

/** 기록이나 덮으며가 있는 해, 오래된 해부터 */
export function entryYears(months: EntryMonth[]): number[] {
  return [...new Set(months.map((m) => yearOf(m.month)))].sort((a, b) => a - b);
}

/** 그 해의 1월~12월 칸 */
export function yearCells(months: EntryMonth[], year: number): MonthCell[] {
  const byMonth = new Map(months.map((m) => [m.month, m]));
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    const found = byMonth.get(month);
    return {
      month,
      m: i + 1,
      entryCount: found?.entryCount ?? 0,
      closingCount: found?.closingCount ?? 0,
    };
  });
}

/** 기록이 있는 바로 앞(-1)·뒤(+1) 해 — 기록 없는 해는 건너뛴다, 없으면 null */
export function adjacentYear(years: number[], year: number, step: -1 | 1): number | null {
  const candidates = step < 0 ? years.filter((y) => y < year) : years.filter((y) => y > year);
  if (candidates.length === 0) return null;
  return step < 0 ? candidates[candidates.length - 1] : candidates[0];
}
