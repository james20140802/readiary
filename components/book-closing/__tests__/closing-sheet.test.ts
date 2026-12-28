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
const { SessionExpiredError } = await import('@/lib/api/fetch');
vi.mock('@/lib/book-closing/client', () => {
  class BookClosingSaveError extends Error {
    constructor(
      readonly userMessage: string | null,
      readonly stale = false
    ) {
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
  updatedAt: '2026-11-25T09:00:00.123456+00:00',
};
const STALE =
  '다른 곳에서 이 책의 후기가 바뀌었어요. 쓰던 글을 따로 옮겨 두고, 닫았다 다시 열어 주세요.';

let onClose: Mock<() => void>;
let onSaved: Mock<(next: OwnBookClosing) => void>;
let onDeleted: Mock<(next: OwnBookClosing) => void>;
let onStale: Mock<() => void>;

const mount = (props: Record<string, unknown> = {}) => {
  render(
    h(ClosingSheet, {
      open: true,
      onClose,
      userBookId: 'ub1',
      initial: null,
      onSaved,
      onDeleted,
      onStale,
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
  onStale = vi.fn<() => void>();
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
    expect(screen.getByText('책 후기')).toBeTruthy();
    expect(screen.getByLabelText('이 책에 남기는 후기')).toBeTruthy();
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
    expect(client.saveBookClosing).toHaveBeenCalledWith('ub1', '글', false, null);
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
    expect(client.saveBookClosing).toHaveBeenCalledWith('ub1', '글', true, null);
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
    expect(screen.getByText('책 후기를 지울까요?')).toBeTruthy();
    expect(screen.getByText('지운 글은 되돌릴 수 없어요.')).toBeTruthy();
    click('지우기');
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(empty));
    expect(client.deleteBookClosing).toHaveBeenCalledWith('ub1', initial.updatedAt);
  });

  it('지우기 실패 문구를 보이고, 그대로 두기는 고치는 화면으로 돌아온다', async () => {
    vi.mocked(client.deleteBookClosing).mockRejectedValue(new client.BookClosingSaveError(null));
    mount({ initial });
    click('지우기');
    click('지우기');
    expect((await screen.findByRole('alert')).textContent).toBe(
      '책 후기를 지우지 못했어요. 잠시 뒤 다시 해 주세요.'
    );
    click('그대로 두기');
    expect(field().value).toBe('예전 글');
  });

  it('지우기 실패는 서버 문구가 아니라 항상 정해진 문구', async () => {
    vi.mocked(client.deleteBookClosing).mockRejectedValue(
      new client.BookClosingSaveError('서버 문구')
    );
    mount({ initial });
    click('지우기');
    click('지우기');
    expect((await screen.findByRole('alert')).textContent).toBe(
      '책 후기를 지우지 못했어요. 잠시 뒤 다시 해 주세요.'
    );
  });

  it('기본 초점: 열면 입력, 버리기 확인은 계속 쓰기, 돌아오면 입력, 지우기 확인은 그대로 두기', () => {
    mount({ initial });
    expect(document.activeElement).toBe(field());
    type('바꿈');
    click('닫기');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '계속 쓰기' }));
    click('계속 쓰기');
    expect(document.activeElement).toBe(field());
    click('지우기');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '그대로 두기' }));
  });

  it('닫았다 다시 열면 입력과 확인 상태가 initial로 돌아간다', () => {
    const props = { open: true, onClose, userBookId: 'ub1', initial, onSaved, onDeleted };
    const view = render(h(ClosingSheet, props));
    type('바꿈');
    click('닫기');
    expect(screen.getByText('쓰던 글을 버릴까요?')).toBeTruthy();
    view.rerender(h(ClosingSheet, { ...props, open: false }));
    view.rerender(h(ClosingSheet, props));
    expect(screen.queryByText('쓰던 글을 버릴까요?')).toBeNull();
    expect(field().value).toBe('예전 글');
  });

  it('세션이 만료되면 문구 없이 그대로 둔다', async () => {
    vi.mocked(client.saveBookClosing).mockRejectedValue(new SessionExpiredError());
    mount();
    type('글');
    click('남기기');
    await waitFor(() => expect(client.saveBookClosing).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field().value).toBe('글');
  });

  it('긴 글은 입력 칸 안에서 넘겨 읽는다 — 시트가 아니라 칸에 최대 높이를 둔다', () => {
    mount();
    expect(field().className).toContain('font-serif');
    expect(field().className).toContain('max-h-[calc(45*var(--sheet-vh,1dvh))]');
    expect(field().className).toContain('overflow-y-auto');
  });

  it('버리기 확인에서 다시 닫으려 하면 닫지 않고 쓰던 글로 돌아온다', () => {
    mount();
    type('쓰던 글');
    click('닫기');
    expect(screen.getByText('쓰던 글을 버릴까요?')).toBeTruthy();
    click('닫기');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText('쓰던 글을 버릴까요?')).toBeNull();
    expect(field().value).toBe('쓰던 글');
    expect(document.activeElement).toBe(field());
  });

  it('고친 뒤 지우기 확인에서 닫으려 하면 고치던 글로 돌아온다', () => {
    mount({ initial });
    type('고치던 글');
    click('지우기');
    expect(screen.getByText('책 후기를 지울까요?')).toBeTruthy();
    click('닫기');
    expect(onClose).not.toHaveBeenCalled();
    expect(client.deleteBookClosing).not.toHaveBeenCalled();
    expect(screen.queryByText('책 후기를 지울까요?')).toBeNull();
    expect(field().value).toBe('고치던 글');
    expect(document.activeElement).toBe(field());
  });

  it('고칠 때는 열 때 본 글의 updatedAt을 보낸다', async () => {
    vi.mocked(client.saveBookClosing).mockResolvedValue(saved);
    mount({ initial });
    type('고친 글');
    click('고쳐 남기기');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(client.saveBookClosing).toHaveBeenCalledWith('ub1', '고친 글', false, initial.updatedAt);
  });

  it('다른 화면이 바꾼 글이면 서버 문구를 보이고 onStale, 쓰던 글과 보낼 시각은 그대로', async () => {
    vi.mocked(client.saveBookClosing).mockRejectedValue(
      new client.BookClosingSaveError(STALE, true)
    );
    mount();
    type('새 기기에서 쓴 글');
    click('남기기');
    expect((await screen.findByRole('alert')).textContent).toBe(STALE);
    expect(onStale).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
    expect(field().value).toBe('새 기기에서 쓴 글');
    // 다시 눌러도 열 때 본 값(null)을 그대로 보낸다 — 다시 열어 다른 글을 보기 전까지 덮어쓰지 않는다
    click('남기기');
    await waitFor(() => expect(client.saveBookClosing).toHaveBeenCalledTimes(2));
    expect(vi.mocked(client.saveBookClosing).mock.calls[1][3]).toBeNull();
  });

  it('지우기도 다른 화면이 바꾼 글이면 그 문구를 보이고 onStale', async () => {
    vi.mocked(client.deleteBookClosing).mockRejectedValue(
      new client.BookClosingSaveError(STALE, true)
    );
    mount({ initial });
    click('지우기');
    click('지우기');
    expect((await screen.findByRole('alert')).textContent).toBe(STALE);
    expect(onStale).toHaveBeenCalledTimes(1);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('저장 중에는 닫기를 무시한다', async () => {
    let resolve!: (v: OwnBookClosing) => void;
    vi.mocked(client.saveBookClosing).mockReturnValue(new Promise((r) => (resolve = r)));
    mount();
    type('글');
    click('남기기');
    click('닫기');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText('쓰던 글을 버릴까요?')).toBeNull();
    await act(async () => resolve(saved));
  });
});
