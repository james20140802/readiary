// @vitest-environment jsdom
import { createElement as h, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookClosing } from '@/lib/book-closing/types';
import type { MyBook } from '@/types/book';
import type { EntryDetailData } from '@/types/entry';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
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
vi.mock('../BookActionsMenu', () => ({
  default: ({ closing }: { closing?: { has: boolean; onOpen: () => void } }) =>
    closing
      ? h(
          'button',
          { type: 'button', 'data-testid': 'menu-closing', onClick: closing.onOpen },
          closing.has ? '고치기 줄' : '쓰기 줄'
        )
      : null,
}));
vi.mock('@/components/ui/Sheet', () => ({
  default: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? h('div', { role: 'dialog' }, children) : null,
}));
vi.mock('../MarkAsFinishedButton', () => ({
  useMarkAsFinished: ({ onFinish }: { onFinish: () => void }) => ({
    finish: onFinish,
    busy: false,
  }),
}));
vi.mock('@/components/book-closing/ClosingSheet', () => ({
  default: (props: {
    open: boolean;
    invite?: boolean;
    initial: unknown;
    onSaved: (next: unknown) => void;
    onDeleted: (next: unknown) => void;
    onStale?: () => void;
  }) =>
    h(
      'div',
      {
        'data-testid': 'closing-sheet',
        'data-open': String(props.open),
        'data-invite': String(!!props.invite),
        'data-has-initial': String(props.initial !== null),
      },
      h('button', { onClick: () => props.onSaved(saved(false)) }, '저장 흉내'),
      h('button', { onClick: () => props.onSaved(saved(true)) }, '나만 저장 흉내'),
      h('button', { onClick: () => props.onDeleted({ mode: 'own', closing: null }) }, '삭제 흉내'),
      h('button', { onClick: () => props.onStale?.() }, '낡음 흉내')
    ),
}));

const { toast } = await import('sonner');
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
const saved = (isPrivate: boolean): BookClosing => ({
  mode: 'own',
  closing: {
    body: '방금 남긴 글',
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-01T09:00:00Z',
    isPrivate,
  },
});
const friendClosing: BookClosing = {
  mode: 'friend',
  closing: { body: '친구의 덮으며', createdAt: '2026-11-25T09:00:00Z' },
};

function detail(
  closing: BookClosing | null | undefined,
  over: { finished?: boolean; entries?: EntryDetailData[]; isFriend?: boolean } = {}
) {
  return h(BookDetailContent, {
    userBook: mine(over.finished ?? true),
    entries: over.entries ?? two,
    userId: 'u',
    isFriend: over.isFriend,
    closing,
  });
}
function show(
  closing: BookClosing | null | undefined,
  over: { finished?: boolean; entries?: EntryDetailData[]; isFriend?: boolean } = {}
) {
  return render(detail(closing, over));
}

/** 원고는 모바일 장과 데스크톱 칸에 두 번 그려진다 — 첫 구역 */
const regions = () => screen.queryAllByRole('region', { name: '책 후기' });

describe('책 상세의 덮으며', () => {
  it('완독한 책이면 원고 맨 위, 기록 제목줄과 첫 기록보다 앞에 놓인다 — 정렬을 바꿔도 앞', () => {
    show(ownClosing());
    expect(regions().length).toBe(2);
    const region = regions()[0];
    const cards = screen.getAllByTestId('entry-card');
    expect(cards.length).toBeGreaterThan(0);
    const heading = screen.getAllByRole('heading', { name: /기록/ })[0];
    expect(region.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const c of cards.slice(0, 2)) {
      expect(region.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    fireEvent.click(screen.getAllByRole('button', { name: /순서 바꾸기/ })[0]);
    for (const c of screen.getAllByTestId('entry-card').slice(0, 2)) {
      expect(
        regions()[0].compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
    // 데스크톱 칸의 복사본도 같다
    const desk = regions()[1];
    const deskHeading = screen.getAllByRole('heading', { name: /이 책에서 남긴 기록/ })[0];
    expect(
      desk.compareDocumentPosition(deskHeading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('처음 남긴 기록이에요 줄보다도 앞에 놓인다', () => {
    show(ownClosing());
    const foot = screen.getAllByText('처음 남긴 기록이에요')[0];
    expect(
      regions()[0].compareDocumentPosition(foot) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('기록이 없는 책에서는 빈 안내문보다 앞에 놓인다', () => {
    show(ownClosing(), { entries: [] });
    const empty = screen.getAllByText('아직 이 책에 남긴 기록이 없어요.')[0];
    expect(
      regions()[0].compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('내 글이 나만 보기면 표시한다', () => {
    show(ownClosing(true));
    expect(screen.getAllByText('나만 보기').length).toBe(2);
  });

  it('읽는 중인 책에는 글이 있어도 구역이 없다', () => {
    show(ownClosing(), { finished: false });
    expect(regions().length).toBe(0);
    expect(screen.queryByText('책 후기')).toBeNull();
  });

  it('closing이 null이거나 글이 없으면 구역도 글자도 없다', () => {
    show(null);
    expect(regions().length).toBe(0);
    expect(screen.queryByText('책 후기')).toBeNull();
    cleanup();
    show({ mode: 'own', closing: null });
    expect(regions().length).toBe(0);
    expect(screen.queryByText('책 후기')).toBeNull();
    cleanup();
    show(undefined);
    expect(screen.queryByText('책 후기')).toBeNull();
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

const sheet = () => screen.getByTestId('closing-sheet');
const finishBook = () => {
  fireEvent.click(screen.getAllByRole('button', { name: '완독' })[0]);
  fireEvent.click(screen.getByRole('button', { name: '다 읽었어요' }));
};

describe('덮으며 쓰는 길', () => {
  it('글이 없는 책을 완독하면 권유 시트가 열리고 토스트는 없다', () => {
    show({ mode: 'own', closing: null }, { finished: false });
    expect(sheet().dataset.open).toBe('false');
    finishBook();
    expect(sheet().dataset.open).toBe('true');
    expect(sheet().dataset.invite).toBe('true');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('이미 글이 있는 책을 다시 완독하면 시트 없이 토스트, 글은 원고 끝에 보인다', () => {
    show(ownClosing(), { finished: false });
    expect(regions().length).toBe(0);
    finishBook();
    expect(sheet().dataset.open).toBe('false');
    expect(toast.success).toHaveBeenCalledWith('다 읽은 책으로 꽂았어요.');
    expect(regions().length).toBe(2);
  });

  it('읽어 오지 못했으면 완독해도 토스트만, 메뉴에 덮으며 줄도 없다', () => {
    show(null, { finished: false });
    finishBook();
    expect(sheet().dataset.open).toBe('false');
    expect(toast.success).toHaveBeenCalledWith('다 읽은 책으로 꽂았어요.');
    expect(screen.queryByTestId('menu-closing')).toBeNull();
  });

  it('메뉴 줄은 완독한 내 책에서만, 글이 있으면 고치기 모드로 연다', () => {
    show({ mode: 'own', closing: null }, { finished: false });
    expect(screen.queryByTestId('menu-closing')).toBeNull();
    cleanup();
    show(ownClosing());
    expect(screen.getAllByTestId('menu-closing')[0].textContent).toBe('고치기 줄');
    fireEvent.click(screen.getAllByTestId('menu-closing')[0]);
    expect(sheet().dataset.open).toBe('true');
    expect(sheet().dataset.invite).toBe('false');
    expect(sheet().dataset.hasInitial).toBe('true');
  });

  it('저장하면 원고 끝에 새 글이 보이고 새 글 토스트를 띄운다', () => {
    show({ mode: 'own', closing: null });
    fireEvent.click(screen.getAllByTestId('menu-closing')[0]);
    fireEvent.click(screen.getByText('저장 흉내'));
    expect(regions().length).toBe(2);
    expect(screen.getAllByText('방금 남긴 글').length).toBe(2);
    expect(toast.success).toHaveBeenCalledWith('책 후기를 남겼어요.', undefined);
    expect(sheet().dataset.open).toBe('false');
  });

  it('나만 보기로 저장하면 설명을 붙인다', () => {
    show({ mode: 'own', closing: null });
    fireEvent.click(screen.getAllByTestId('menu-closing')[0]);
    fireEvent.click(screen.getByText('나만 저장 흉내'));
    expect(toast.success).toHaveBeenCalledWith('책 후기를 남겼어요.', {
      description: '나만 보여요',
    });
  });

  it('고치기에서 저장하면 고쳤다는 토스트', () => {
    show(ownClosing());
    fireEvent.click(screen.getAllByTestId('menu-closing')[0]);
    fireEvent.click(screen.getByText('저장 흉내'));
    expect(toast.success).toHaveBeenCalledWith('책 후기를 고쳤어요.', undefined);
    expect(screen.queryByText('덮으며 본문이에요')).toBeNull();
  });

  it('지우면 구역이 사라지고 토스트를 띄운다', () => {
    show(ownClosing());
    fireEvent.click(screen.getAllByTestId('menu-closing')[0]);
    fireEvent.click(screen.getByText('삭제 흉내'));
    expect(regions().length).toBe(0);
    expect(toast.success).toHaveBeenCalledWith('책 후기를 지웠어요.');
    expect(sheet().dataset.open).toBe('false');
  });

  it('닫히는 동안 시트가 받는 모드와 글은 그대로다', () => {
    show({ mode: 'own', closing: null }, { finished: false });
    finishBook();
    fireEvent.click(screen.getByText('저장 흉내'));
    expect(sheet().dataset.open).toBe('false');
    expect(sheet().dataset.invite).toBe('true');
    expect(sheet().dataset.hasInitial).toBe('false');
  });
});

describe('덮으며 prop과 화면의 맞춤', () => {
  it('서버가 새 closing을 내려주면(새로 읽기 뒤) 원고 끝의 글이 바뀐다', () => {
    const view = show(ownClosing());
    expect(screen.getAllByText('덮으며 본문이에요').length).toBe(2);
    view.rerender(detail(saved(false)));
    expect(screen.queryByText('덮으며 본문이에요')).toBeNull();
    expect(screen.getAllByText('방금 남긴 글').length).toBe(2);
  });

  it('저장한 값은 같은 옛 prop으로 다시 그려도 되돌아가지 않는다', () => {
    const old = ownClosing();
    const view = show(old);
    fireEvent.click(screen.getAllByTestId('menu-closing')[0]);
    fireEvent.click(screen.getByText('저장 흉내'));
    expect(screen.getAllByText('방금 남긴 글').length).toBe(2);
    view.rerender(detail(old));
    expect(screen.getAllByText('방금 남긴 글').length).toBe(2);
    expect(screen.queryByText('덮으며 본문이에요')).toBeNull();
  });

  it('다른 화면이 바꾼 글이라 거절되면 뒤의 화면을 새로 읽고 시트는 열어 둔다', () => {
    show(ownClosing());
    fireEvent.click(screen.getAllByTestId('menu-closing')[0]);
    refresh.mockClear();
    fireEvent.click(screen.getByText('낡음 흉내'));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sheet().dataset.open).toBe('true');
  });
});
