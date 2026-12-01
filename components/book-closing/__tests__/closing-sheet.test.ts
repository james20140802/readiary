// @vitest-environment jsdom
import { createElement as h, type ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { OwnBookClosing, OwnBookClosingText } from '@/lib/book-closing/types';

// 시트는 열렸을 때만 제목·닫기 버튼·몸을 그린다
vi.mock('@/components/ui/Sheet', () => ({
  default: function Sheet({
    open,
    onClose,
    title,
    children,
  }: {
    open: boolean;
    onClose: () => void;
    title?: string;
    children: ReactNode;
  }) {
    return open
      ? h(
          'div',
          { role: 'dialog' },
          h('h2', null, title),
          h('button', { type: 'button', onClick: onClose }, '닫기'),
          children
        )
      : null;
  },
}));
vi.mock('@/lib/api/fetch', () => ({
  apiFetch: vi.fn(),
  SessionExpiredError: class SessionExpiredError extends Error {},
}));
vi.mock('@/lib/book-closing/client', () => {
  class BookClosingSaveError extends Error {
    constructor(readonly userMessage: string | null) {
      super('book closing save failed');
    }
  }
  return { saveBookClosing: vi.fn(), deleteBookClosing: vi.fn(), BookClosingSaveError };
});

const client = await import('@/lib/book-closing/client');
const { default: ClosingSheet } = await import('../ClosingSheet');

const saved: OwnBookClosing = {
  mode: 'own',
  closing: { body: '글', isPrivate: false, createdAt: 't', updatedAt: 't' },
};
const empty: OwnBookClosing = { mode: 'own', closing: null };
const initial: OwnBookClosingText = {
  body: '예전 글',
  isPrivate: false,
  createdAt: 't',
  updatedAt: 't',
};

let onClose: Mock<() => void>;
let onSaved: Mock<(next: OwnBookClosing) => void>;
let onDeleted: Mock<(next: OwnBookClosing) => void>;

const mount = (props: Record<string, unknown> = {}) => {
  render(
    h(ClosingSheet, {
      open: true,
      onClose,
      userBookId: 'ub1',
      initial: null,
      onSaved,
      onDeleted,
      ...props,
    })
  );
};
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const field = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const type = (value: string) => fireEvent.change(field(), { target: { value } });

beforeEach(() => {
  onClose = vi.fn<() => void>();
  onSaved = vi.fn<(next: OwnBookClosing) => void>();
  onDeleted = vi.fn<(next: OwnBookClosing) => void>();
  vi.mocked(client.saveBookClosing).mockReset();
  vi.mocked(client.deleteBookClosing).mockReset();
});
afterEach(cleanup);

describe('ClosingSheet', () => {
  it('권유: 제목·라벨·다음에가 보이고 빈 입력에서 남기기는 꺼져 있다', () => {
    mount({ invite: true });
    expect(screen.getByText('다 읽은 책으로 꽂았어요.')).toBeTruthy();
    expect(screen.getByLabelText('이 책을 덮으며 남길 말이 있나요?')).toBeTruthy();
    expect(screen.getByRole('button', { name: '다음에' })).toBeTruthy();
    expect((screen.getByRole('button', { name: '남기기' }) as HTMLButtonElement).disabled).toBe(
      true
    );
    type('   ');
    expect((screen.getByRole('button', { name: '남기기' }) as HTMLButtonElement).disabled).toBe(
      true
    );
  });

  it('invite가 아니면 다음에가 없고 제목은 덮으며', () => {
    mount();
    expect(screen.queryByRole('button', { name: '다음에' })).toBeNull();
    expect(screen.getByText('덮으며')).toBeTruthy();
    expect(screen.getByLabelText('이 책을 덮으며 남기는 글')).toBeTruthy();
  });

  it('글을 쓰고 남기면 한 번만 저장하고 응답 값으로 onSaved를 부른다', async () => {
    let resolve!: (v: OwnBookClosing) => void;
    vi.mocked(client.saveBookClosing).mockReturnValue(new Promise((r) => (resolve = r)));
    mount({ invite: true });
    type('글');
    click('남기기');
    expect(screen.getByRole('button', { name: '남기는 중…' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '남기는 중…' }));
    expect(client.saveBookClosing).toHaveBeenCalledTimes(1);
    expect(client.saveBookClosing).toHaveBeenCalledWith('ub1', '글', false);
    await act(async () => resolve(saved));
    expect(onSaved).toHaveBeenCalledWith(saved);
  });

  it('나만 보기를 켜면 세 번째 인자가 true', async () => {
    vi.mocked(client.saveBookClosing).mockResolvedValue(saved);
    mount();
    expect(screen.getByText('친구가 볼 수 있어요.')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch'));
    expect(screen.getByText('나만 볼 수 있어요.')).toBeTruthy();
    type('글');
    click('남기기');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(client.saveBookClosing).toHaveBeenCalledWith('ub1', '글', true);
  });

  it('저장 실패하면 문구를 alert로 보이고 입력은 그대로', async () => {
    vi.mocked(client.saveBookClosing).mockRejectedValue(
      new client.BookClosingSaveError('다 읽은 책에만 남길 수 있어요.')
    );
    mount();
    type('글');
    click('남기기');
    expect((await screen.findByRole('alert')).textContent).toBe('다 읽은 책에만 남길 수 있어요.');
    expect(field().value).toBe('글');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('쓴 뒤 닫으려 하면 확인 → 계속 쓰기는 글 유지, 버리기는 onClose', () => {
    mount();
    type('글');
    click('닫기');
    expect(screen.getByText('쓰던 글을 버릴까요?')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    click('계속 쓰기');
    expect(field().value).toBe('글');
    click('닫기');
    click('버리기');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('아무것도 안 쓰고 다음에는 바로 onClose', () => {
    mount({ invite: true });
    click('다음에');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('고치기: 기존 글이 들어 있고 지우기는 확인 뒤에 지운다', async () => {
    vi.mocked(client.deleteBookClosing).mockResolvedValue(empty);
    mount({ initial });
    expect(field().value).toBe('예전 글');
    expect(screen.getByRole('button', { name: '고쳐 남기기' })).toBeTruthy();
    click('지우기');
    expect(screen.getByText('덮으며 남긴 글을 지울까요?')).toBeTruthy();
    expect(screen.getByText('지운 글은 되돌릴 수 없어요.')).toBeTruthy();
    click('지우기');
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(empty));
    expect(client.deleteBookClosing).toHaveBeenCalledWith('ub1');
  });

  it('지우기 실패 문구를 보이고, 그대로 두기는 고치는 화면으로 돌아온다', async () => {
    vi.mocked(client.deleteBookClosing).mockRejectedValue(new client.BookClosingSaveError(null));
    mount({ initial });
    click('지우기');
    click('지우기');
    expect((await screen.findByRole('alert')).textContent).toBe(
      '덮으며를 지우지 못했어요. 잠시 뒤 다시 해 주세요.'
    );
    click('그대로 두기');
    expect(field().value).toBe('예전 글');
  });
});
