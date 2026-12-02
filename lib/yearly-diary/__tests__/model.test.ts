import { describe, expect, it } from 'vitest';
import {
  diaryHref,
  diaryNeighbors,
  diarySummary,
  finishedLabel,
  isEmptyDiary,
  parseDiaryYear,
  readingHeading,
} from '../model';

describe('parseDiaryYear', () => {
  it('네 자리 숫자이고 1900~2100이면 해를 돌려준다', () => {
    expect(parseDiaryYear('2026')).toBe(2026);
    expect(parseDiaryYear('1900')).toBe(1900);
    expect(parseDiaryYear('2100')).toBe(2100);
  });

  it('그 밖의 값은 null이다', () => {
    for (const bad of ['abc', '20260', '026', '1899', '2101', '2026.0', ' 2026', '-2026', '']) {
      expect(parseDiaryYear(bad)).toBeNull();
    }
  });
});

describe('diaryHref', () => {
  it('해의 일기장 경로를 돌려준다', () => {
    expect(diaryHref(2026)).toBe('/profile/diary/2026');
  });
});

describe('diaryNeighbors', () => {
  it('prev는 더 이른 해, next는 더 늦은 해다', () => {
    expect(diaryNeighbors([2027, 2026, 2024], 2026)).toEqual({ prev: 2024, next: 2027 });
  });

  it('이웃이 없으면 null이다', () => {
    expect(diaryNeighbors([2026], 2026)).toEqual({ prev: null, next: null });
  });

  it('목록에 없는 해는 가장 가까운 이웃을 준다', () => {
    expect(diaryNeighbors([2027, 2024], 2025)).toEqual({ prev: 2024, next: 2027 });
  });
});

describe('finishedLabel', () => {
  it('완독 날짜가 있으면 월과 일을 쓴다', () => {
    expect(finishedLabel({ finishedOn: '2026-04-02', month: 4 })).toBe('4월 2일');
  });

  it('완독 날짜가 없으면 달만 쓴다', () => {
    expect(finishedLabel({ finishedOn: null, month: 2 })).toBe('2월');
  });
});

describe('diarySummary', () => {
  it('맨 위 숫자 한 줄을 만든다', () => {
    expect(diarySummary({ bookCount: 7, sentenceCount: 132 })).toBe('책 7권, 문장 132개');
    expect(diarySummary({ bookCount: 0, sentenceCount: 3 })).toBe('문장 3개');
    expect(diarySummary({ bookCount: 2, sentenceCount: 0 })).toBe('책 2권');
    expect(diarySummary({ bookCount: 0, sentenceCount: 0 })).toBe('');
  });
});

describe('readingHeading', () => {
  it('올해면 읽고 있는 책, 지난해면 이 해에 읽던 책이다', () => {
    expect(readingHeading(2026, '2026-12-02')).toBe('읽고 있는 책');
    expect(readingHeading(2025, '2026-12-02')).toBe('이 해에 읽던 책');
  });
});

describe('isEmptyDiary', () => {
  it('완독과 읽은 책이 모두 없으면 빈 해다', () => {
    expect(
      isEmptyDiary({ year: 1999, bookCount: 0, sentenceCount: 0, finished: [], reading: [] })
    ).toBe(true);
  });
});
