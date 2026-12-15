import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { trackServer } from '@/lib/analytics/server';
import { countMyBooks } from '@/lib/analytics/counts';
import { POST } from '../route';
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/analytics/server', () => ({ trackServer: vi.fn() }));
vi.mock('@/lib/analytics/counts', () => ({ countMyBooks: vi.fn() }));
const id = '10000000-0000-4000-8000-000000000001';
const rpc = vi.fn();
const getUser = vi.fn();
const request = (body: unknown) =>
  new Request('http://localhost/api/books/new', { method: 'POST', body: JSON.stringify(body) });
beforeEach(() => {
  vi.mocked(trackServer).mockClear();
  rpc.mockReset().mockResolvedValue({
    data: { book_id: 'book', user_book_id: 'shelf', replayed: false },
    error: null,
  });
  getUser.mockResolvedValue({ data: { user: { id: 'owner' } }, error: null });
  vi.mocked(createSupabaseServerClient).mockResolvedValue({ auth: { getUser }, rpc } as never);
});
describe('atomic book registration API', () => {
  it('normalizes optional fields and passes no caller-supplied owner to the RPC', async () => {
    const response = await POST(
      request({
        title: ' 제목 ',
        author: ' 작가 ',
        isbn: '',
        client_request_id: id,
        user_id: 'intruder',
      })
    );
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('register_book_idempotently', {
      p_request_id: id,
      p_title: '제목',
      p_author: '작가',
      p_total_pages: null,
      p_isbn: null,
      p_cover_url: null,
    });
    expect(await response.json()).toEqual({
      success: true,
      book_id: 'book',
      user_book_id: 'shelf',
      replayed: false,
    });
  });
  it('saves the original cover instead of the Kakao thumbnail', async () => {
    await POST(
      request({
        title: 't',
        author: 'a',
        client_request_id: id,
        cover_url:
          'https://search1.kakaocdn.net/thumb/R120x174.q85/?fname=http%3A%2F%2Ft1.daumcdn.net%2Flbook%2Fimage%2F525352%3Ftimestamp%3D20260829111003',
      })
    );
    expect(rpc.mock.calls[0][1].p_cover_url).toBe(
      'https://t1.daumcdn.net/lbook/image/525352?timestamp=20260829111003'
    );
  });
  it('preserves replay results', async () => {
    rpc.mockResolvedValue({
      data: { book_id: 'book', user_book_id: 'shelf', replayed: true },
      error: null,
    });
    expect(
      (await (await POST(request({ title: 't', author: 'a', client_request_id: id }))).json())
        .replayed
    ).toBe(true);
  });
  it('uses a fresh UUID for legacy clients', async () => {
    await POST(request({ title: 't', author: 'a' }));
    expect(rpc.mock.calls[0][1].p_request_id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it.each(['bad', null, 123])('rejects invalid request ID %s', async (client_request_id) => {
    expect((await POST(request({ title: 't', author: 'a', client_request_id }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('returns conflict for changed payload', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PT409' } });
    expect((await POST(request({ title: 't', author: 'a', client_request_id: id }))).status).toBe(
      409
    );
  });
  it('does not report success on transactional failure', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23503' } });
    expect((await POST(request({ title: 't', author: 'a' }))).status).toBe(500);
  });
  it('requires authentication', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await POST(request({ title: 't', author: 'a' }))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('book_registered analytics', () => {
  it('새로 등록한 책만 센다', async () => {
    await POST(request({ title: 't', author: 'a', client_request_id: id }));
    expect(trackServer).toHaveBeenCalledTimes(1);
    expect(vi.mocked(trackServer).mock.calls[0][0]).toBe('owner');
    expect(vi.mocked(trackServer).mock.calls[0][2]).toEqual({ dedupeKey: 'book:shelf' });
  });

  it('재시도(replayed)와 실패는 보내지 않는다', async () => {
    rpc.mockResolvedValue({
      data: { book_id: 'book', user_book_id: 'shelf', replayed: true },
      error: null,
    });
    await POST(request({ title: 't', author: 'a', client_request_id: id }));
    rpc.mockResolvedValue({ data: null, error: { code: 'x' } });
    await POST(request({ title: 't', author: 'a', client_request_id: id }));
    expect(trackServer).not.toHaveBeenCalled();
  });

  it('source는 닫힌 목록 값만 받고 없으면 manual, n번째는 늦게 센다', async () => {
    vi.mocked(countMyBooks).mockResolvedValue(2);
    await POST(request({ title: 't', author: 'a', source: 'barcode' }));
    await POST(request({ title: 't', author: 'a', source: 'evil' }));
    const [first, second] = vi
      .mocked(trackServer)
      .mock.calls.map((c) => c[1] as () => Promise<unknown>);
    expect(await first()).toEqual({ name: 'book_registered', source: 'barcode', nth_book: 2 });
    expect(await second()).toEqual({ name: 'book_registered', source: 'manual', nth_book: 2 });
    vi.mocked(countMyBooks).mockResolvedValue(null);
    expect(await first()).toBeNull();
  });
});
