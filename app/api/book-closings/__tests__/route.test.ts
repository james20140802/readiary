import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { DELETE, PUT } from '../route';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('@/lib/supabase/getServerUser', () => ({ getServerUser: () => getUser() }));

const getUser = vi.fn();
const rpc = vi.fn();
const me = '10000000-0000-4000-8000-000000000001';
const book = '10000000-0000-4000-8000-000000000002';
const NO_STORE = 'private, no-store, max-age=0';
const BODY_MESSAGE = '글을 확인해 주세요. 10,000자까지 남길 수 있어요.';
const KNOWN_MESSAGE = '다시 열어서 시도해 주세요.';
const STALE_MESSAGE =
  '다른 곳에서 이 책의 후기가 바뀌었어요. 쓰던 글을 따로 옮겨 두고, 닫았다 다시 열어 주세요.';
const KNOWN = '2026-11-25T09:00:00.123456+00:00';

const req = (method: string, body: unknown) =>
  new Request('http://localhost/api/book-closings', {
    method,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const put = (body: unknown) => req('PUT', body);
const del = (body: unknown) => req('DELETE', body);

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: { id: me } }, error: null });
  rpc.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(createSupabaseServerClient).mockResolvedValue({ rpc } as never);
});

describe('PUT /api/book-closings', () => {
  it('로그인하지 않았으면 401이고 RPC를 부르지 않는다', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await PUT(put({ userBookId: book, body: '글', isPrivate: false }));
    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toBe(NO_STORE);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('저장하고 closing을 돌려준다', async () => {
    const closing = {
      mode: 'own',
      closing: { body: '글', isPrivate: true, createdAt: 'a', updatedAt: 'b' },
    };
    rpc.mockResolvedValue({ data: closing, error: null });
    const response = await PUT(
      put({ userBookId: book, body: '글', isPrivate: true, knownUpdatedAt: KNOWN })
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ closing });
    expect(response.headers.get('Cache-Control')).toBe(NO_STORE);
    expect(rpc).toHaveBeenCalledWith('save_book_closing', {
      p_user_book_id: book,
      p_body: '글',
      p_is_private: true,
      p_known_updated_at: KNOWN,
    });
  });

  it('앞뒤 빈 줄을 깎은 본문을 보내고, 글이 없다고 본 화면은 null을 보낸다', async () => {
    rpc.mockResolvedValue({ data: { mode: 'own', closing: null }, error: null });
    await PUT(
      put({
        userBookId: book,
        body: '\n\n  첫 줄\n\n둘째 줄 \n\n',
        isPrivate: false,
        knownUpdatedAt: null,
      })
    );
    expect(rpc).toHaveBeenCalledWith('save_book_closing', {
      p_user_book_id: book,
      p_body: '첫 줄\n\n둘째 줄',
      p_is_private: false,
      p_known_updated_at: null,
    });
  });

  it('다른 화면이 바꾼 글이면 400과 stale 표시', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'stale_closing' } });
    const response = await PUT(
      put({ userBookId: book, body: '글', isPrivate: false, knownUpdatedAt: null })
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: STALE_MESSAGE, code: 'stale_closing' });
  });

  it.each([
    ['본문이 JSON이 아님', '{', undefined],
    ['userBookId 형식', { userBookId: 'abc', body: '글', isPrivate: false }, '책을 확인해 주세요.'],
    ['userBookId 없음', { body: '글', isPrivate: false }, '책을 확인해 주세요.'],
    ['body 없음', { userBookId: book, isPrivate: false }, BODY_MESSAGE],
    ['body 숫자', { userBookId: book, body: 1, isPrivate: false }, BODY_MESSAGE],
    ['공백뿐인 body', { userBookId: book, body: ' \n\t ', isPrivate: false }, BODY_MESSAGE],
    [
      '10,001자 body',
      { userBookId: book, body: 'a'.repeat(10001), isPrivate: false },
      BODY_MESSAGE,
    ],
    ['isPrivate 없음', { userBookId: book, body: '글' }, '공개 범위를 확인해 주세요.'],
    [
      'isPrivate 문자열',
      { userBookId: book, body: '글', isPrivate: 'true' },
      '공개 범위를 확인해 주세요.',
    ],
    ['knownUpdatedAt 없음', { userBookId: book, body: '글', isPrivate: false }, KNOWN_MESSAGE],
    [
      'knownUpdatedAt 숫자',
      { userBookId: book, body: '글', isPrivate: false, knownUpdatedAt: 1 },
      KNOWN_MESSAGE,
    ],
    [
      'knownUpdatedAt 날짜 아님',
      { userBookId: book, body: '글', isPrivate: false, knownUpdatedAt: 'yesterday' },
      KNOWN_MESSAGE,
    ],
  ])('%s: 400이고 RPC를 부르지 않는다', async (_name, body, message) => {
    const response = await PUT(put(body));
    expect(response.status).toBe(400);
    if (message) expect((await response.json()).error).toBe(message);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('10,000자 본문은 통과한다', async () => {
    rpc.mockResolvedValue({ data: { mode: 'own', closing: null }, error: null });
    const response = await PUT(
      put({ userBookId: book, body: 'a'.repeat(10000), isPrivate: false, knownUpdatedAt: null })
    );
    expect(response.status).toBe(200);
  });

  it('완독하지 않은 책이면 400과 안내 문구', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'not_finished' } });
    const response = await PUT(
      put({ userBookId: book, body: '글', isPrivate: false, knownUpdatedAt: null })
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('다 읽은 책에만 남길 수 있어요.');
  });

  it('알 수 없는 RPC 오류는 내부 문구 없이 500, 로그에는 코드만', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: '비밀 글' } });
    const response = await PUT(
      put({ userBookId: book, body: '글', isPrivate: false, knownUpdatedAt: null })
    );
    expect(response.status).toBe(500);
    expect((await response.json()).error).toBe(
      '책 후기를 남기지 못했어요. 잠시 뒤 다시 해 주세요.'
    );
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('비밀 글');
  });
});

describe('DELETE /api/book-closings', () => {
  it('로그인하지 않았으면 401', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await DELETE(del({ userBookId: book }));
    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('지우고 closing을 돌려준다', async () => {
    const closing = { mode: 'own', closing: null };
    rpc.mockResolvedValue({ data: closing, error: null });
    const response = await DELETE(del({ userBookId: book, knownUpdatedAt: KNOWN }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ closing });
    expect(rpc).toHaveBeenCalledWith('delete_book_closing', {
      p_user_book_id: book,
      p_known_updated_at: KNOWN,
    });
  });

  it('다른 화면이 바꾼 글이면 400과 stale 표시', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'stale_closing' } });
    const response = await DELETE(del({ userBookId: book, knownUpdatedAt: KNOWN }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: STALE_MESSAGE, code: 'stale_closing' });
  });

  it.each([
    ['본문이 JSON이 아님', '{'],
    ['userBookId 형식', { userBookId: 'abc' }],
    ['userBookId 없음', {}],
    ['knownUpdatedAt 없음', { userBookId: book }],
    ['knownUpdatedAt 날짜 아님', { userBookId: book, knownUpdatedAt: 'x' }],
  ])('%s: 400', async (_name, body) => {
    const response = await DELETE(del(body));
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('알 수 없는 오류는 500과 fallback', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'x' } });
    const response = await DELETE(del({ userBookId: book, knownUpdatedAt: null }));
    expect(response.status).toBe(500);
    expect((await response.json()).error).toBe(
      '책 후기를 지우지 못했어요. 잠시 뒤 다시 해 주세요.'
    );
  });
});
