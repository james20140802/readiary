// @vitest-environment jsdom
import { createElement as h, useEffect, useRef, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// 시트는 열렸을 때만 그리고, 닫히면(움직임 없이) 곧바로 onAfterClose를 부른다
vi.mock('@/components/ui/Sheet', () => ({
  default: function Sheet({
    open,
    onAfterClose,
    children,
  }: {
    open: boolean;
    onAfterClose?: () => void;
    children: ReactNode;
  }) {
    const was = useRef(open);
    useEffect(() => {
      if (was.current && !open) onAfterClose?.();
      was.current = open;
    }, [open, onAfterClose]);
    return open ? h('div', { role: 'dialog' }, children) : null;
  },
}));
vi.mock('@/components/export/ExportRecordsSheet', () => ({ default: () => null }));
vi.mock('../UnfinishBookSheet', () => ({ default: () => null }));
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

describe('책 메뉴의 이 책의 문장 고르기', () => {
  it('onPickSentence를 넘길 때만 보인다 — 다 읽지 않은 책에도', () => {
    expect(rowNames(open({}))).not.toContain('이 책의 문장 고르기');
    cleanup();
    expect(rowNames(open({ onPickSentence: vi.fn() }))).toContain('이 책의 문장 고르기');
  });

  it('발췌집·책갈피 아래, 완독 취소 위에 놓인다', () => {
    const names = rowNames(
      open({
        isFinished: true,
        onUnfinish: vi.fn(),
        bookmark: { picked: false, onChange: vi.fn() },
        onPickSentence: vi.fn(),
      })
    );
    expect(names.slice(0, 4)).toEqual([
      '발췌집 펼치기',
      '책갈피',
      '이 책의 문장 고르기',
      '완독 취소',
    ]);
  });

  it('누르면 메뉴를 닫고, 다 닫힌 뒤에 부른다', async () => {
    const onPickSentence = vi.fn();
    const dialog = open({ onPickSentence });
    fireEvent.click(
      Array.from(dialog.querySelectorAll('button')).find(
        (b) => b.textContent === '이 책의 문장 고르기'
      )!
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onPickSentence).not.toHaveBeenCalled(); // 시트가 초점을 돌려준 다음 차례에
    await waitFor(() => expect(onPickSentence).toHaveBeenCalledTimes(1));
  });

  it('고르지 않고 닫으면 부르지 않는다', async () => {
    const onPickSentence = vi.fn();
    open({ onPickSentence });
    // 다른 줄(기록 꺼내기)로 닫는다
    fireEvent.click(screen.getByText('기록 꺼내기'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onPickSentence).not.toHaveBeenCalled();
  });
});
