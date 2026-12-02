// @vitest-environment jsdom
import { createElement as h, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/Sheet', () => ({
  default: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? h('div', { role: 'dialog' }, children) : null,
}));
vi.mock('@/components/export/ExportRecordsSheet', () => ({ default: () => null }));
vi.mock('../UnfinishBookSheet', () => ({
  default: ({ hasClosing }: { hasClosing?: boolean }) =>
    h('div', { 'data-testid': 'unfinish', 'data-has-closing': String(!!hasClosing) }),
}));
vi.mock('../BookBookmarkAction', () => ({ default: () => h('button', null, '책갈피') }));
vi.mock('@/lib/api/fetch', () => ({
  apiFetch: vi.fn(),
  SessionExpiredError: class SessionExpiredError extends Error {},
}));

const { default: BookActionsMenu } = await import('../BookActionsMenu');

afterEach(cleanup);

const open = (props: Record<string, unknown>) => {
  render(h(BookActionsMenu, { userBookId: 'ub1', title: '책', bookId: 'b1', ...props }));
  fireEvent.click(screen.getByRole('button', { name: '책 메뉴' }));
  return screen.getByRole('dialog');
};
const rowNames = (dialog: HTMLElement) =>
  Array.from(dialog.querySelectorAll('a, button')).map((el) => el.textContent?.trim());

describe('책 메뉴의 덮으며 줄', () => {
  it('완독한 책에서 글이 없으면 쓰기, 있으면 고치기', () => {
    expect(
      rowNames(open({ isFinished: true, closing: { has: false, onOpen: vi.fn() } }))
    ).toContain('책 후기 쓰기');
    cleanup();
    const names = rowNames(open({ isFinished: true, closing: { has: true, onOpen: vi.fn() } }));
    expect(names).toContain('책 후기 고치기');
    expect(names).not.toContain('책 후기 쓰기');
  });

  it('읽는 중이거나 closing이 없으면 줄이 없다', () => {
    const none = (names: (string | undefined)[]) => names.every((n) => !n?.startsWith('덮으며'));
    expect(
      none(rowNames(open({ isFinished: false, closing: { has: false, onOpen: vi.fn() } })))
    ).toBe(true);
    cleanup();
    expect(none(rowNames(open({ isFinished: true })))).toBe(true);
  });

  it('발췌집·책갈피 다음, 이 책의 문장 고르기 앞에 놓인다', () => {
    const names = rowNames(
      open({
        isFinished: true,
        bookmark: { picked: false, onChange: vi.fn() },
        onPickSentence: vi.fn(),
        closing: { has: false, onOpen: vi.fn() },
      })
    );
    expect(names.slice(0, 4)).toEqual([
      '발췌집 펼치기',
      '책갈피',
      '책 후기 쓰기',
      '이 책의 문장 고르기',
    ]);
  });

  it('누르면 메뉴를 닫고 onOpen을 한 번 부른다', () => {
    const onOpen = vi.fn();
    const dialog = open({ isFinished: true, closing: { has: false, onOpen } });
    fireEvent.click(
      Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === '책 후기 쓰기')!
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('완독 취소 시트에 글이 있는지 알린다', () => {
    render(
      h(BookActionsMenu, {
        userBookId: 'u',
        title: '책',
        isFinished: true,
        onUnfinish: vi.fn(),
        closing: { has: true, onOpen: vi.fn() },
      })
    );
    expect(screen.getByTestId('unfinish').dataset.hasClosing).toBe('true');
    cleanup();
    render(
      h(BookActionsMenu, { userBookId: 'u', title: '책', isFinished: true, onUnfinish: vi.fn() })
    );
    expect(screen.getByTestId('unfinish').dataset.hasClosing).toBe('false');
  });

  it('책 지우기 확인이 덮으며 남긴 글도 지워진다고 알린다', () => {
    open({});
    fireEvent.click(screen.getByText('이 책 지우기'));
    expect(screen.getByText(/덮으며 남긴 글이 모두 지워져요/)).toBeTruthy();
  });
});
