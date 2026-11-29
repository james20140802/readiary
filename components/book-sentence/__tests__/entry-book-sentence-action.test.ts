// @vitest-environment jsdom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.fn();
const toastError = vi.fn();
const toastSuccess = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({
  toast: {
    success: (m: string, o?: unknown) => toastSuccess(m, o),
    error: (m: string) => toastError(m),
  },
}));
vi.mock('@/lib/api/fetch', () => ({
  apiFetch: (...a: unknown[]) => apiFetch(...a),
  SessionExpiredError: class SessionExpiredError extends Error {},
}));

const { default: EntryBookSentenceAction } = await import('../EntryBookSentenceAction');
const { SessionExpiredError } = await import('@/lib/api/fetch');

const onStart = vi.fn();
const onChange = vi.fn();
const show = (over: Record<string, unknown> = {}) =>
  render(
    h(EntryBookSentenceAction, {
      entryId: 'e1',
      userBookId: 'ub1',
      quote: '문장',
      picked: false,
      onStart,
      onChange,
      ...over,
    })
  );

const sentence = (over: Record<string, unknown> = {}) => ({
  mode: 'own',
  entryId: 'e1',
  source: 'picked',
  friendFallback: null,
  ...over,
});
const res = (body: unknown, ok = true) =>
  ({ ok, status: ok ? 200 : 500, json: async () => body }) as unknown as Response;

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('EntryBookSentenceAction', () => {
  it.each([null, '', '   \n'])('문장이 없는 기록(%j)에는 그리지 않는다', (quote) => {
    const { container } = show({ quote });
    expect(container.innerHTML).toBe('');
  });

  it('고르지 않은 기록은 "이 책의 문장으로", 고른 기록은 "이 책의 문장에서 내리기"', () => {
    const { rerender } = show();
    expect(screen.getByRole('button', { name: '이 책의 문장으로' })).toBeTruthy();
    rerender(
      h(EntryBookSentenceAction, {
        entryId: 'e1',
        userBookId: 'ub1',
        quote: '문장',
        picked: true,
        onStart,
        onChange,
      })
    );
    expect(screen.getByRole('button', { name: '이 책의 문장에서 내리기' })).toBeTruthy();
  });

  it('누르면 메뉴를 먼저 닫고 이 책의 문장으로 저장해 알린다', async () => {
    apiFetch.mockResolvedValue(res({ sentence: sentence() }));
    show();
    fireEvent.click(screen.getByRole('button', { name: '이 책의 문장으로' }));
    expect(onStart).toHaveBeenCalled();
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(true));
    expect(apiFetch.mock.calls[0][0]).toBe('/api/book-sentences');
    expect(apiFetch.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(apiFetch.mock.calls[0][1].body)).toEqual({
      userBookId: 'ub1',
      entryId: 'e1',
    });
    expect(toastSuccess).toHaveBeenCalledWith('이 책의 문장으로 골랐어요', undefined);
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ['other', '나만 보여요 · 친구에게는 다른 문장이 보여요'],
    ['none', '나만 보여요'],
  ] as const)('나만 보기 기록을 고르면 친구에게 어떻게 보일지(%s) 함께 알린다', async (f, text) => {
    apiFetch.mockResolvedValue(res({ sentence: sentence({ friendFallback: f }) }));
    show();
    fireEvent.click(screen.getByRole('button', { name: '이 책의 문장으로' }));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('이 책의 문장으로 골랐어요', { description: text })
    );
  });

  it('내리면 선택을 풀고 알린다', async () => {
    apiFetch.mockResolvedValue(res({ sentence: sentence({ entryId: null, source: null }) }));
    show({ picked: true });
    fireEvent.click(screen.getByRole('button', { name: '이 책의 문장에서 내리기' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(false));
    expect(JSON.parse(apiFetch.mock.calls[0][1].body)).toEqual({
      userBookId: 'ub1',
      entryId: null,
    });
    expect(toastSuccess).toHaveBeenCalledWith('이 책의 문장에서 내렸어요', undefined);
    expect(refresh).toHaveBeenCalled();
  });

  it('저장하지 못하면 그대로 두고 알린다', async () => {
    apiFetch.mockResolvedValue(res({ error: 'x' }, false));
    show();
    fireEvent.click(screen.getByRole('button', { name: '이 책의 문장으로' }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('문장을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.')
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('서버가 알려 준 문구가 있으면 그대로 알린다', async () => {
    apiFetch.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: '고를 수 없는 기록이에요.' }),
    } as unknown as Response);
    show();
    fireEvent.click(screen.getByRole('button', { name: '이 책의 문장으로' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('고를 수 없는 기록이에요.'));
  });

  it('누르는 사이 다시 눌러도 한 번만 저장한다', () => {
    apiFetch.mockImplementation(() => new Promise<Response>(() => {}));
    show();
    const button = screen.getByRole('button', { name: '이 책의 문장으로' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it('세션이 만료되면 오류 토스트를 띄우지 않는다', async () => {
    apiFetch.mockRejectedValue(new SessionExpiredError());
    show();
    fireEvent.click(screen.getByRole('button', { name: '이 책의 문장으로' }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    await Promise.resolve();
    expect(toastError).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
