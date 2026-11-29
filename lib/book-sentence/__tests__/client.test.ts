import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, SessionExpiredError } from '@/lib/api/fetch';
import { BookSentenceSaveError, saveBookSentence } from '../client';

vi.mock('@/lib/api/fetch', () => ({
  apiFetch: vi.fn(),
  SessionExpiredError: class SessionExpiredError extends Error {},
}));

const sentence = { mode: 'own', entryId: 'e1', source: 'picked', friendFallback: null };

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

describe('saveBookSentence', () => {
  it('PUT으로 보내고 sentence를 돌려준다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(Response.json({ sentence }));
    expect(await saveBookSentence('b1', 'e1')).toEqual(sentence);
    const [url, init] = vi.mocked(apiFetch).mock.calls[0];
    expect(url).toBe('/api/book-sentences');
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(init?.body as string)).toEqual({ userBookId: 'b1', entryId: 'e1' });
  });

  it('entryId null도 그대로 보낸다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(Response.json({ sentence }));
    await saveBookSentence('b1', null);
    expect(JSON.parse(vi.mocked(apiFetch).mock.calls[0][1]?.body as string)).toEqual({
      userBookId: 'b1',
      entryId: null,
    });
  });

  it('실패 응답이면 throw한다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(Response.json({ error: 'x' }, { status: 500 }));
    await expect(saveBookSentence('b1', 'e1')).rejects.toThrow();
  });

  it('400이면 서버가 준 문구를 userMessage로 담아 던진다', async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      Response.json({ error: '고를 수 없는 기록이에요.' }, { status: 400 })
    );
    const error = await saveBookSentence('b1', 'e1').catch((e) => e);
    expect(error).toBeInstanceOf(BookSentenceSaveError);
    expect(error.userMessage).toBe('고를 수 없는 기록이에요.');
  });

  it('500이거나 본문을 읽을 수 없으면 userMessage는 null이다', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(Response.json({ error: 'x' }, { status: 500 }));
    expect(await saveBookSentence('b1', 'e1').catch((e) => e)).toMatchObject({ userMessage: null });
    vi.mocked(apiFetch).mockResolvedValueOnce(new Response('oops', { status: 400 }));
    expect(await saveBookSentence('b1', 'e1').catch((e) => e)).toMatchObject({ userMessage: null });
  });

  it('SessionExpiredError는 그대로 던진다', async () => {
    vi.mocked(apiFetch).mockImplementation(async () => {
      throw new SessionExpiredError();
    });
    await expect(saveBookSentence('b1', 'e1')).rejects.toThrow(SessionExpiredError);
  });
});
