// @vitest-environment jsdom
import { createElement as h, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookClosing } from '@/lib/book-closing/types';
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
vi.mock('@/components/EntryCard', () => ({
  default: ({ quote }: { quote?: string | null }) =>
    h('article', { 'data-testid': 'entry-card' }, quote),
}));
vi.mock('@/components/entries/EntryEditSheet', () => ({ default: () => null }));
vi.mock('../BookActionsMenu', () => ({ default: () => null }));

const { default: BookDetailContent } = await import('../BookDetailContent');

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const book = { id: 'b1', title: '시험 책', author: null, total_pages: 300, cover_url: null };
const mine = (isFinished: boolean): MyBook => ({
  id: 'ub1',
  book_id: 'b1',
  progress: null,
  created_at: null,
  is_finished: isFinished,
  last_read_page: 100,
  books: book,
});

function entry(id: string, date: string, quote: string): EntryDetailData {
  return {
    entry: {
      id,
      date,
      created_at: `${date}T09:00:00Z`,
      quote,
      note: null,
      from_page: null,
      to_page: null,
      is_private: false,
      book,
    },
    userId: 'u',
    initialLiked: false,
    initialLikeCount: 0,
    initialCommentCount: 0,
  };
}

const two = [entry('e1', '2026-10-02', '문장 하나'), entry('e2', '2026-11-20', '문장 둘')];

const ownClosing = (isPrivate = false): BookClosing => ({
  mode: 'own',
  closing: {
    body: '덮으며 본문이에요',
    createdAt: '2026-11-25T09:00:00Z',
    updatedAt: '2026-11-25T09:00:00Z',
    isPrivate,
  },
});
const friendClosing: BookClosing = {
  mode: 'friend',
  closing: { body: '친구의 덮으며', createdAt: '2026-11-25T09:00:00Z' },
};

function show(
  closing: BookClosing | null | undefined,
  over: { finished?: boolean; entries?: EntryDetailData[]; isFriend?: boolean } = {}
) {
  return render(
    h(BookDetailContent, {
      userBook: mine(over.finished ?? true),
      entries: over.entries ?? two,
      userId: 'u',
      isFriend: over.isFriend,
      closing,
    })
  );
}

/** 원고는 모바일 장과 데스크톱 칸에 두 번 그려진다 — 첫 구역 */
const regions = () => screen.queryAllByRole('region', { name: '덮으며' });

describe('책 상세의 덮으며', () => {
  it('완독한 책이면 마지막 기록 뒤에 놓인다 — 정렬을 바꿔도 뒤', () => {
    show(ownClosing());
    expect(regions().length).toBe(2);
    const region = regions()[0];
    const cards = screen.getAllByTestId('entry-card');
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards.slice(0, 2)) {
      expect(c.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    fireEvent.click(screen.getAllByRole('button', { name: /순서 바꾸기/ })[0]);
    for (const c of screen.getAllByTestId('entry-card').slice(0, 2)) {
      expect(
        c.compareDocumentPosition(regions()[0]) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
  });

  it('처음 남긴 기록이에요 줄보다도 뒤에 놓인다', () => {
    show(ownClosing());
    const foot = screen.getAllByText('처음 남긴 기록이에요')[0];
    expect(
      foot.compareDocumentPosition(regions()[0]) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('내 글이 나만 보기면 표시한다', () => {
    show(ownClosing(true));
    expect(screen.getAllByText('나만 보기').length).toBe(2);
  });

  it('읽는 중인 책에는 글이 있어도 구역이 없다', () => {
    show(ownClosing(), { finished: false });
    expect(regions().length).toBe(0);
    expect(screen.queryByText('덮으며')).toBeNull();
  });

  it('closing이 null이거나 글이 없으면 구역도 글자도 없다', () => {
    show(null);
    expect(regions().length).toBe(0);
    expect(screen.queryByText('덮으며')).toBeNull();
    cleanup();
    show({ mode: 'own', closing: null });
    expect(regions().length).toBe(0);
    expect(screen.queryByText('덮으며')).toBeNull();
    cleanup();
    show(undefined);
    expect(screen.queryByText('덮으며')).toBeNull();
  });

  it('기록이 없는 책에서도 보인다', () => {
    show(ownClosing(), { entries: [] });
    expect(regions().length).toBe(2);
  });

  it('친구 화면은 친구 글을 보이고 나만 보기는 없다', () => {
    show(friendClosing, { isFriend: true });
    expect(regions().length).toBe(1);
    expect(screen.getByText('친구의 덮으며')).toBeTruthy();
    expect(screen.queryByText('나만 보기')).toBeNull();
  });
});
