import { describe, expect, it } from 'vitest';
import {
  canAddToExport,
  DEFAULT_EXCERPT_EXPORT_MAX_PER_BOOK,
  exceedsExportLimit,
  excerptExportLimit,
  initialExportSelection,
} from '@/lib/export/excerpt-limit';

const q = (id: string, bookTitle?: string) => ({ id, ...(bookTitle ? { bookTitle } : {}) });

describe('excerptExportLimit', () => {
  it('기본은 5문장이다', () => {
    expect(DEFAULT_EXCERPT_EXPORT_MAX_PER_BOOK).toBe(5);
    expect(excerptExportLimit(undefined)).toBe(5);
  });

  it('운영 값이 양의 정수면 그 값을 쓰고, 아니면 기본값을 쓴다', () => {
    expect(excerptExportLimit('3')).toBe(3);
    for (const bad of ['', '0', '-1', '2.5', 'abc']) expect(excerptExportLimit(bad)).toBe(5);
  });
});

describe('책마다 세는 제한', () => {
  const quotes = [q('a1', 'A'), q('a2', 'A'), q('a3', 'A'), q('b1', 'B')];

  it('넘는 책이 있을 때만 고른다', () => {
    expect(exceedsExportLimit(quotes, 3, 'x')).toBe(false);
    expect(exceedsExportLimit(quotes, 2, 'x')).toBe(true);
  });

  it('처음엔 책마다 앞에서부터 제한 수만큼 고른다', () => {
    expect(initialExportSelection(quotes, 2, 'x')).toEqual(['a1', 'a2', 'b1']);
  });

  it('같은 책을 다 골랐으면 더 못 고르고, 다른 책은 고를 수 있다', () => {
    const selected = new Set(['a1', 'a2']);
    expect(canAddToExport(quotes, selected, 'a3', 2, 'x')).toBe(false);
    expect(canAddToExport(quotes, selected, 'b1', 2, 'x')).toBe(true);
  });

  it('제목이 같아도 책이 다르면(bookKey) 따로 센다', () => {
    const same = [
      { id: '1', bookTitle: '같은 제목', bookKey: 'x' },
      { id: '2', bookTitle: '같은 제목', bookKey: 'x' },
      { id: '3', bookTitle: '같은 제목', bookKey: 'y' },
      { id: '4', bookTitle: '같은 제목', bookKey: 'y' },
    ];
    expect(exceedsExportLimit(same, 2, '달')).toBe(false);
    expect(initialExportSelection(same, 1, '달')).toEqual(['1', '3']);
  });

  it('책 이름이 없으면 발췌집의 책 하나로 센다', () => {
    expect(exceedsExportLimit([q('1'), q('2'), q('3')], 2, '책')).toBe(true);
  });
});
