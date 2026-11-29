// @vitest-environment jsdom
import { createElement as h, type ReactNode } from 'react';
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BookSentence } from '@/lib/book-sentence/types';
import type { MyBook } from '@/types/book';
import type { EntryDetailData } from '@/types/entry';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/shell/TopBarContext', () => ({
  useTopBar: () => undefined,
  TopBarActions: () => null,
}));
vi.mock('@/components/shell/Leaves', () => ({
  Leaves: ({ children }: { children: ReactNode }) => h('div', null, children),
  Leaf: ({ children }: { children: ReactNode }) => h('div', null, children),
}));
vi.mock('@/components/EntryCard', () => ({ default: () => null }));
vi.mock('@/components/entries/EntryEditSheet', () => ({ default: () => null }));
vi.mock('../BookActionsMenu', () => ({ default: () => null }));

const { default: BookDetailContent } = await import('../BookDetailContent');

afterEach(cleanup);

const book = { id: 'b1', title: '시험 책', author: null, total_pages: 300, cover_url: null };
const userBook: MyBook = {
  id: 'ub1',
  book_id: 'b1',
  progress: null,
  created_at: null,
  is_finished: false,
  last_read_page: 100,
  books: book,
};

function entry(
  id: string,
  date: string,
  over: { quote?: string | null; note?: string | null; page?: number | null }
): EntryDetailData {
  return {
    entry: {
      id,
      date,
      created_at: `${date}T09:00:00Z`,
      quote: over.quote ?? null,
      note: over.note ?? null,
      from_page: over.page ?? null,
      to_page: over.page ?? null,
      is_private: false,
      book,
    },
    userId: 'u',
    initialLiked: false,
    initialLikeCount: 0,
    initialCommentCount: 0,
  };
}

const three = [
  entry('e1', '2026-10-02', { quote: '문장 고른 것', page: 91 }),
  entry('e0', '2026-09-01', { quote: '문장 처음' }),
  entry('e2', '2026-11-20', { quote: '문장 최근' }),
];

const own = (entryId: string): BookSentence => ({
  mode: 'own',
  entryId,
  source: 'picked',
  friendFallback: null,
});

/** 간지(BookStack)만 — 원고 목록에도 같은 문장이 있어 문서 전체로는 가를 수 없다 */
function slip(entries: EntryDetailData[], sentence?: BookSentence | null, isFriend = false) {
  const { container } = render(
    h(BookDetailContent, { userBook, entries, userId: 'u', sentence, isFriend })
  );
  const stack = container.querySelector<HTMLElement>('[role="group"]');
  if (!stack) throw new Error('간지가 그려지지 않았어요');
  return within(stack);
}

describe('책 상세의 표지 위 간지', () => {
  it('고른 문장이 있으면 그 문장과 그 기록의 날짜·쪽수를 보인다', () => {
    const s = slip(three, own('e1'));
    expect(s.getByText('문장 고른 것')).toBeTruthy();
    expect(s.getByText('10.2 · p.91')).toBeTruthy();
    expect(s.queryByText('문장 최근')).toBeNull();
    expect(s.queryByText(/11\.20/)).toBeNull();
  });

  it('sentence가 없거나 null이면 가장 최근 기록을 보인다', () => {
    expect(slip(three).getByText('문장 최근')).toBeTruthy();
    cleanup();
    expect(slip(three, null).getByText('문장 최근')).toBeTruthy();
  });

  it('entryId가 목록에 없으면 가장 최근 기록을 보인다', () => {
    const s = slip(three, own('missing'));
    expect(s.getByText('문장 최근')).toBeTruthy();
    expect(s.queryByText('문장 고른 것')).toBeNull();
  });

  it('친구의 책도 고른 문장을 보인다', () => {
    const s = slip(three, { mode: 'friend', entryId: 'e1' }, true);
    expect(s.getByText('문장 고른 것')).toBeTruthy();
    expect(s.queryByText('문장 최근')).toBeNull();
  });

  it('문장이 하나도 없고 생각만 있으면 가장 최근 생각을 보인다', () => {
    const notes = [
      entry('n1', '2026-10-02', { note: '생각 이전' }),
      entry('n2', '2026-11-20', { note: '생각 최근' }),
    ];
    const s = slip(notes, null);
    expect(s.getByText('생각 최근')).toBeTruthy();
    expect(s.queryByText('생각 이전')).toBeNull();
  });
});
