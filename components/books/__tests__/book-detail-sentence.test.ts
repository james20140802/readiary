// @vitest-environment jsdom
import { createElement as h, Fragment, type ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookSentence, OwnBookSentence } from '@/lib/book-sentence/types';
import type { MyBook } from '@/types/book';
import type { EntryDetailData } from '@/types/entry';

const refresh = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();
const saveBookSentence = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({
  toast: {
    success: (m: string, o?: unknown) => toastSuccess(m, o),
    error: (m: string) => toastError(m),
  },
}));
vi.mock('@/lib/book-sentence/client', () => ({
  saveBookSentence: (...a: unknown[]) => saveBookSentence(...a),
  BookSentenceSaveError: class BookSentenceSaveError extends Error {
    constructor(readonly userMessage: string | null) {
      super('book sentence save failed');
    }
  },
}));
vi.mock('@/components/shell/TopBarContext', () => ({
  useTopBar: () => undefined,
  TopBarActions: () => null,
}));
vi.mock('@/components/shell/Leaves', () => ({
  Leaves: ({ children }: { children: ReactNode }) => h('div', null, children),
  Leaf: ({ children }: { children: ReactNode }) => h('div', null, children),
}));
vi.mock('@/components/EntryCard', () => ({
  default: () =>
    h(
      'article',
      { 'data-testid': 'entry-card' },
      h('button', null, '좋아요'),
      h('button', null, '댓글'),
      h('button', null, '고치기')
    ),
}));
vi.mock('@/components/entries/EntryEditSheet', () => ({ default: () => null }));
// 책 메뉴는 여는 단추와 '이 책의 문장 고르기' 줄만 — 줄은 onPickSentence를 넘길 때만 생긴다
vi.mock('../BookActionsMenu', () => ({
  default: ({ onPickSentence }: { onPickSentence?: () => void }) =>
    h(
      Fragment,
      null,
      h('button', { type: 'button', 'aria-label': '책 메뉴' }),
      onPickSentence &&
        h('button', { type: 'button', onClick: onPickSentence }, '이 책의 문장 고르기')
    ),
}));

const { default: BookDetailContent } = await import('../BookDetailContent');

beforeEach(() => vi.clearAllMocks());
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

const saved = (entryId: string | null, over: Partial<OwnBookSentence> = {}): OwnBookSentence => ({
  mode: 'own',
  entryId,
  source: 'picked',
  friendFallback: null,
  ...over,
});

function showOwn(entries: EntryDetailData[], sentence: BookSentence | null = own('e1')) {
  const utils = render(h(BookDetailContent, { userBook, entries, userId: 'u', sentence }));
  const slipText = () =>
    utils.container.querySelector<HTMLElement>('[role="group"]')?.textContent ?? '';
  return { ...utils, slipText };
}

const openPicker = () =>
  fireEvent.click(screen.getByRole('button', { name: '이 책의 문장 고르기' }));
/** 원고는 모바일 장과 데스크톱 칸에 두 번 그려진다 — 첫 고르기 안에서 찾는다 */
const picker = () =>
  within(
    screen
      .getAllByRole('radiogroup', { name: '이 책의 문장' })[0]
      .closest<HTMLElement>('[data-book-sentence-picker]')!
  );
const pickRadio = (text: string) =>
  picker()
    .getAllByRole('radio')
    .find((r) => r.textContent?.includes(text)) as HTMLButtonElement;

describe('책 메뉴에서 이 책의 문장 고르기', () => {
  it('문장이 2개 이상인 내 책에만 메뉴 줄이 있다', () => {
    showOwn([three[0], entry('n', '2026-10-05', { note: '생각' })]);
    expect(screen.queryByRole('button', { name: '이 책의 문장 고르기' })).toBeNull();
    cleanup();
    showOwn(three);
    expect(screen.getByRole('button', { name: '이 책의 문장 고르기' })).toBeTruthy();
    cleanup();
    render(
      h(BookDetailContent, {
        userBook,
        entries: three,
        userId: 'u',
        isFriend: true,
        sentence: null,
      })
    );
    expect(screen.queryByRole('button', { name: '이 책의 문장 고르기' })).toBeNull();
  });

  it('누르면 원고 자리에 고르기가 열리고 기록 카드의 버튼은 사라진다(정렬은 남는다)', () => {
    showOwn(three);
    expect(screen.getAllByTestId('entry-card').length).toBeGreaterThan(0);
    openPicker();
    expect(screen.getAllByText('이 책의 문장을 골라 주세요').length).toBe(2);
    expect(screen.queryByTestId('entry-card')).toBeNull();
    expect(screen.queryByRole('button', { name: '고치기' })).toBeNull();
    expect(screen.queryByRole('button', { name: '좋아요' })).toBeNull();
    expect(screen.queryByText('처음 남긴 기록이에요')).toBeNull();
    expect(screen.getAllByRole('button', { name: /순서 바꾸기/ }).length).toBe(2);
    // 지금 문장(없으면 첫 문장)에 초점이 간다
    expect(document.activeElement).toBe(pickRadio('문장 고른 것'));
  });

  it('문장을 고르면 저장하고 닫은 뒤 간지가 그 문장으로 바뀐다', async () => {
    saveBookSentence.mockResolvedValue(saved('e0', { friendFallback: 'other' }));
    const { slipText, rerender } = showOwn(three);
    expect(slipText()).toContain('문장 고른 것');
    openPicker();
    fireEvent.click(pickRadio('문장 처음'));
    expect(saveBookSentence).toHaveBeenCalledWith('ub1', 'e0');
    await waitFor(() => expect(screen.queryByRole('radiogroup')).toBeNull());
    expect(slipText()).toContain('문장 처음');
    expect(toastSuccess).toHaveBeenCalledWith('이 책의 문장으로 골랐어요', {
      description: '나만 보여요 · 친구에게는 다른 문장이 보여요',
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId('entry-card').length).toBeGreaterThan(0);
    // 닫히면 초점은 책 메뉴로 돌아간다
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '책 메뉴' }));

    // 새로 받은 서버 값(고른 문장과 같다)이 와도 간지는 그대로다
    rerender(
      h(BookDetailContent, { userBook, entries: three, userId: 'u', sentence: saved('e0') })
    );
    expect(slipText()).toContain('문장 처음');
  });

  it('공개 안내가 없으면 설명 없이 알린다', async () => {
    saveBookSentence.mockResolvedValue(saved('e2'));
    showOwn(three);
    openPicker();
    fireEvent.click(pickRadio('문장 최근'));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('이 책의 문장으로 골랐어요', undefined)
    );
  });

  it('서버가 알려 준 문구가 있으면 그대로 알린다', async () => {
    const { BookSentenceSaveError } = await import('@/lib/book-sentence/client');
    saveBookSentence.mockRejectedValueOnce(new BookSentenceSaveError('고를 수 없는 기록이에요.'));
    showOwn(three);
    openPicker();
    fireEvent.click(pickRadio('문장 처음'));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('고를 수 없는 기록이에요.'));
  });

  it('저장하지 못하면 고르기를 그대로 두고 알린다 — 다시 누르면 다시 저장한다', async () => {
    saveBookSentence.mockRejectedValueOnce(new Error('x'));
    const { slipText } = showOwn(three);
    openPicker();
    fireEvent.click(pickRadio('문장 처음'));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('문장을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.')
    );
    expect(picker().getByText('이 책의 문장을 골라 주세요')).toBeTruthy();
    expect(slipText()).toContain('문장 고른 것');
    expect(refresh).not.toHaveBeenCalled();
    await waitFor(() => expect(pickRadio('문장 처음').disabled).toBe(false));

    saveBookSentence.mockResolvedValueOnce(saved('e0'));
    fireEvent.click(pickRadio('문장 처음'));
    expect(saveBookSentence).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByRole('radiogroup')).toBeNull());
  });

  it('세션이 만료되면 오류 토스트 없이 고르기를 그대로 둔다', async () => {
    const { SessionExpiredError } = await import('@/lib/api/fetch');
    saveBookSentence.mockRejectedValueOnce(new SessionExpiredError());
    showOwn(three);
    openPicker();
    fireEvent.click(pickRadio('문장 처음'));
    await waitFor(() => expect(pickRadio('문장 처음').disabled).toBe(false));
    expect(toastError).not.toHaveBeenCalled();
  });

  it('저장하는 사이 다른 문장을 눌러도 한 번만 저장한다', () => {
    saveBookSentence.mockImplementation(() => new Promise(() => {}));
    showOwn(three);
    openPicker();
    fireEvent.click(pickRadio('문장 처음'));
    fireEvent.click(pickRadio('문장 최근'));
    expect(saveBookSentence).toHaveBeenCalledTimes(1);
  });

  it('자동으로 두기는 자동 기준으로 되돌리고 알린다', async () => {
    saveBookSentence.mockResolvedValue(saved('e2', { source: 'auto' }));
    const { slipText } = showOwn(three);
    openPicker();
    fireEvent.click(picker().getByRole('button', { name: '자동으로 두기' }));
    expect(saveBookSentence).toHaveBeenCalledWith('ub1', null);
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('자동으로 두었어요', undefined));
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(slipText()).toContain('문장 최근');
  });

  it('취소와 Esc는 저장하지 않고 닫는다', () => {
    showOwn(three);
    openPicker();
    fireEvent.click(picker().getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '책 메뉴' }));
    openPicker();
    act(() => {
      fireEvent.keyDown(pickRadio('문장 처음'), { key: 'Escape' });
    });
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(saveBookSentence).not.toHaveBeenCalled();
  });
});
