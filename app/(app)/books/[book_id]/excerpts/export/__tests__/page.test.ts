import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchBookExcerpts = vi.fn();
const fetchBookSentence = vi.fn();
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock('@/lib/books/fetchBookExcerpts', () => ({ fetchBookExcerpts }));
vi.mock('@/lib/book-sentence/server', () => ({ fetchBookSentence }));
vi.mock('@/components/excerpt-export/ExcerptExportFlow', () => ({ default: () => null }));

const { default: Page } = await import('../page');
const open = async () =>
  (
    (await Page({ params: Promise.resolve({ book_id: 'b1' }) })) as unknown as {
      props: Record<string, unknown>;
    }
  ).props;

const entry = (id: string, quote: string | null, is_private = false) => ({
  id,
  date: '2026-03-01',
  quote,
  is_private,
});
const data = {
  userBookId: 'ub1',
  bookTitle: '책',
  author: null,
  isFinished: true,
  entries: [entry('e1', '문장', true), entry('e2', null), entry('e3', '둘째')],
};

beforeEach(() => {
  fetchBookExcerpts.mockResolvedValue(data);
  fetchBookSentence.mockResolvedValue({ entryId: 'e3' });
});

describe('책별 발췌집 내보내기 페이지', () => {
  it('문장이 있는 기록만 비공개 여부와 함께 넘기고, 이 책의 문장을 표지로 준다', async () => {
    const props = await open();
    expect(props.quotes).toEqual([
      { id: 'e1', date: '2026-03-01', quote: '문장', isPrivate: true },
      { id: 'e3', date: '2026-03-01', quote: '둘째', isPrivate: false },
    ]);
    expect(props.coverQuote).toBe('둘째');
    expect(props.backHref).toBe('/books/b1/excerpts');
  });

  it('이 책의 문장을 읽지 못해도 연다', async () => {
    fetchBookSentence.mockResolvedValue(null);
    expect((await open()).coverQuote).toBeNull();
  });

  it('없는 책은 404, 완독 전이면 책으로, 문장이 없으면 발췌집으로 보낸다', async () => {
    fetchBookExcerpts.mockResolvedValue(null);
    await expect(open()).rejects.toThrow('NOT_FOUND');
    fetchBookExcerpts.mockResolvedValue({ ...data, isFinished: false });
    await expect(open()).rejects.toThrow('REDIRECT /books/b1');
    fetchBookExcerpts.mockResolvedValue({ ...data, entries: [entry('e2', null)] });
    await expect(open()).rejects.toThrow('REDIRECT /books/b1/excerpts');
  });
});
