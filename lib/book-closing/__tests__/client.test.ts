import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, SessionExpiredError } from '@/lib/api/fetch';
import { BookClosingSaveError, deleteBookClosing, saveBookClosing } from '../client';

vi.mock('@/lib/api/fetch', () => ({
  apiFetch: vi.fn(),
  SessionExpiredError: class SessionExpiredError extends Error {},
}));

const closing = {
  mode: 'own',
  closing: { body: '글', isPrivate: true, createdAt: 'a', updatedAt: 'b' },
};

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

describe('saveBookClosing', () => {
  it('PUT으로 보내고 closing을 돌려준다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(Response.json({ closing }));
    expect(await saveBookClosing('b1', '글', true, '2026-11-25T09:00:00.123456+00:00')).toEqual(
      closing
    );
    const [url, init] = vi.mocked(apiFetch).mock.calls[0];
    expect(url).toBe('/api/book-closings');
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(init?.body as string)).toEqual({
      userBookId: 'b1',
      body: '글',
      isPrivate: true,
      knownUpdatedAt: '2026-11-25T09:00:00.123456+00:00',
    });
  });

  it('400이면 서버가 준 문구를 userMessage로 담아 던진다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      Response.json({ error: '다 읽은 책에만 남길 수 있어요.' }, { status: 400 })
    );
    const error = await saveBookClosing('b1', '글', false, null).catch((e) => e);
    expect(error).toBeInstanceOf(BookClosingSaveError);
    expect(error.userMessage).toBe('다 읽은 책에만 남길 수 있어요.');
    expect(error.stale).toBe(false);
  });

  it('다른 화면이 바꾼 글이면 stale이 참이다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      Response.json({ error: '바뀌었어요', code: 'stale_closing' }, { status: 400 })
    );
    const error = await saveBookClosing('b1', '글', false, null).catch((e) => e);
    expect(error).toMatchObject({ userMessage: '바뀌었어요', stale: true });
  });

  it('500이거나 본문을 읽을 수 없으면 userMessage는 null이다', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(Response.json({ error: 'x' }, { status: 500 }));
    expect(await saveBookClosing('b1', '글', false, null).catch((e) => e)).toMatchObject({
      userMessage: null,
    });
    vi.mocked(apiFetch).mockResolvedValueOnce(new Response('oops', { status: 400 }));
    expect(await saveBookClosing('b1', '글', false, null).catch((e) => e)).toMatchObject({
      userMessage: null,
    });
  });

  it('SessionExpiredError는 그대로 던진다', async () => {
    vi.mocked(apiFetch).mockImplementation(async () => {
      throw new SessionExpiredError();
    });
    await expect(saveBookClosing('b1', '글', false, null)).rejects.toThrow(SessionExpiredError);
  });
});

describe('deleteBookClosing', () => {
  it('DELETE로 보내고 closing을 돌려준다', async () => {
    const empty = { mode: 'own', closing: null };
    vi.mocked(apiFetch).mockResolvedValue(Response.json({ closing: empty }));
    expect(await deleteBookClosing('b1', null)).toEqual(empty);
    const [url, init] = vi.mocked(apiFetch).mock.calls[0];
    expect(url).toBe('/api/book-closings');
    expect(init?.method).toBe('DELETE');
    expect(JSON.parse(init?.body as string)).toEqual({ userBookId: 'b1', knownUpdatedAt: null });
  });

  it('다른 화면이 바꾼 글이면 stale과 서버 문구를 담는다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      Response.json({ error: '바뀌었어요', code: 'stale_closing' }, { status: 400 })
    );
    const error = await deleteBookClosing('b1', 't').catch((e) => e);
    expect(error).toMatchObject({ userMessage: '바뀌었어요', stale: true });
  });

  it('실패하면 BookClosingSaveError', async () => {
    vi.mocked(apiFetch).mockResolvedValue(Response.json({ error: 'x' }, { status: 500 }));
    await expect(deleteBookClosing('b1', null)).rejects.toBeInstanceOf(BookClosingSaveError);
  });
});
