import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { GET } from '../route';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));

const getUser = vi.fn();
const rpc = vi.fn();
const fetchMock = vi.fn();
const kakaoDoc = { title: '소년이 온다', authors: ['한강'], isbn: '8936434268 9788936434267' };
const search = (q: string) =>
  GET(new Request(`http://localhost/api/books/search?q=${encodeURIComponent(q)}`));
const kakaoUrl = () => new URL(fetchMock.mock.calls[0][0]);

beforeEach(() => {
  getUser.mockResolvedValue({ data: { user: { id: 'u' } } });
  rpc.mockReset();
  rpc.mockResolvedValue({ data: 'ok', error: null });
  vi.mocked(createSupabaseServerClient).mockResolvedValue({ auth: { getUser }, rpc } as never);
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('KAKAO_REST_API_KEY', 'kakao');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('책 찾기 API', () => {
  it('찾을 때마다 계정의 책 검색 횟수를 센다', async () => {
    fetchMock.mockResolvedValue(Response.json({ documents: [] }));
    await search('한강');
    expect(rpc).toHaveBeenCalledWith('take_rate_limit', { p_action: 'book_search' });
  });

  it('10분 한도를 넘으면 카카오에 묻지 않고 429와 안내를 돌려준다', async () => {
    rpc.mockResolvedValue({ data: 'burst', error: null });
    const res = await search('한강');
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(await res.json()).toEqual({
      code: 'rate_limited',
      error: '짧은 시간에 책을 너무 많이 찾았어요. 10분쯤 뒤에 다시 해 주세요.',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('하루 한도를 넘으면 내일 다시 하라고 안내한다', async () => {
    rpc.mockResolvedValue({ data: 'daily', error: null });
    const res = await search('한강');
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe('오늘은 책을 너무 많이 찾았어요. 내일 다시 해 주세요.');
  });

  it('횟수를 세지 못하면(마이그레이션 적용 전 등) 막지 않고 찾는다', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockResolvedValue(Response.json({ documents: [kakaoDoc] }));
    expect((await search('한강')).status).toBe(200);
  });

  it('빈 검색어는 세지 않는다', async () => {
    expect((await search('  ')).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('로그인하지 않으면 찾지 않는다', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await search('한강')).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('제목만이 아니라 지은이로도 찾도록 대상을 정하지 않는다', async () => {
    fetchMock.mockResolvedValue(Response.json({ documents: [kakaoDoc] }));
    const res = await search('한강');
    expect(kakaoUrl().searchParams.get('target')).toBeNull();
    expect(kakaoUrl().searchParams.get('query')).toBe('한강');
    expect((await res.json()).documents).toEqual([kakaoDoc]);
  });

  it('ISBN 하나면 하이픈을 걷어 ISBN으로만 찾는다', async () => {
    fetchMock.mockResolvedValue(Response.json({ documents: [kakaoDoc] }));
    await search('978-89-364-3426-7');
    expect(kakaoUrl().searchParams.get('target')).toBe('isbn');
    expect(kakaoUrl().searchParams.get('query')).toBe('9788936434267');
  });

  it('카카오가 모르는 ISBN은 빈 결과 그대로', async () => {
    fetchMock.mockResolvedValue(Response.json({ documents: [] }));
    const { documents } = await (await search('9788936434267')).json();
    expect(documents).toEqual([]);
  });

  it('카카오 오류는 502로 알린다', async () => {
    fetchMock.mockResolvedValue(Response.json({ errorType: 'x' }, { status: 401 }));
    expect((await search('한강')).status).toBe(502);
  });
});
