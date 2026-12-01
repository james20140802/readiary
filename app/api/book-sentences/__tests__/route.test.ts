import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { PUT } from '../route';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('@/lib/supabase/getServerUser', () => ({ getServerUser: () => getUser() }));

const getUser = vi.fn();
const rpc = vi.fn();
const me = '10000000-0000-4000-8000-000000000001';
const book = '10000000-0000-4000-8000-000000000002';
const entry = '10000000-0000-4000-8000-000000000003';
const NO_STORE = 'private, no-store, max-age=0';

const put = (body: unknown) =>
  new Request('http://localhost/api/book-sentences', {
    method: 'PUT',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: { id: me } }, error: null });
  rpc.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(createSupabaseServerClient).mockResolvedValue({ rpc } as never);
});

describe('PUT /api/book-sentences', () => {
  it('로그인하지 않았으면 401이고 RPC를 부르지 않는다', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await PUT(put({ userBookId: book, entryId: entry }));
    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toBe(NO_STORE);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('고른 문장을 돌려준다', async () => {
    const sentence = { mode: 'own', entryId: entry, source: 'picked', friendFallback: null };
    rpc.mockResolvedValue({ data: sentence, error: null });
    const response = await PUT(put({ userBookId: book, entryId: entry }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sentence });
    expect(response.headers.get('Cache-Control')).toBe(NO_STORE);
    expect(rpc).toHaveBeenCalledWith('set_book_sentence', {
      p_user_book_id: book,
      p_entry_id: entry,
    });
  });

  it('entryId가 null이면 자동으로 되돌린다', async () => {
    rpc.mockResolvedValue({ data: { mode: 'own', source: 'auto' }, error: null });
    await PUT(put({ userBookId: book, entryId: null }));
    expect(rpc).toHaveBeenCalledWith('set_book_sentence', {
      p_user_book_id: book,
      p_entry_id: null,
    });
  });

  it.each([
    ['본문이 JSON이 아님', '{'],
    ['배열', []],
    ['userBookId 형식', { userBookId: 'abc', entryId: entry }],
    ['userBookId 없음', { entryId: entry }],
    ['entryId 형식', { userBookId: book, entryId: 'abc' }],
    ['entryId 없음', { userBookId: book }],
    ['entryId 숫자', { userBookId: book, entryId: 1 }],
  ])('%s: 400이고 RPC를 부르지 않는다', async (_name, body) => {
    const response = await PUT(put(body));
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('고를 수 없는 기록이면 400과 안내 문구', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'invalid_entry' } });
    const response = await PUT(put({ userBookId: book, entryId: entry }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('고를 수 없는 기록이에요.');
  });

  it('알 수 없는 RPC 오류는 내부 문구 없이 500, 로그에는 코드만', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: '비밀 문장' } });
    const response = await PUT(put({ userBookId: book, entryId: entry }));
    expect(response.status).toBe(500);
    expect((await response.json()).error).toBe('문장을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.');
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('비밀 문장');
  });
});
