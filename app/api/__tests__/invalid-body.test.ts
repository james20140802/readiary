import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { POST as acceptFriend } from '../friends/accept/route';
import { DELETE as cancelFriend } from '../friends/cancel/route';
import { DELETE as declineFriend } from '../friends/decline/route';
import { DELETE as removeFriend } from '../friends/remove/route';
import { POST as searchFriend } from '../friends/search/route';
import { POST as sendFriend } from '../friends/send/route';
import { POST as like } from '../likes/route';
import { POST as comment } from '../comments/route';
import { PATCH as editEntry } from '../entries/[entry_id]/edit/route';
import { POST as newEntry } from '../entries/new/route';
import { POST as newBook } from '../books/new/route';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('@/lib/notifications/notify', () => ({
  notifyEntryEvent: vi.fn(),
  notifyFriendEvent: vi.fn(),
  retractFriendRequestNotification: vi.fn(),
  retractLikeNotification: vi.fn(),
}));
vi.mock('@/lib/analytics/server', () => ({ trackServer: vi.fn() }));

const ENTRY_ID = '11111111-1111-4111-8111-111111111111';

/** 본문을 읽기 전에 닿는 조회(기록 수정의 소유권 대조)만 답하고, 쓰기는 기록해 둔다 */
function stub(user: { id: string } | null) {
  const writes = vi.fn();
  const chain: Record<string, unknown> = {};
  for (const name of ['select', 'eq', 'or', 'order', 'limit', 'in']) chain[name] = () => chain;
  chain.maybeSingle = async () => ({
    data: { id: ENTRY_ID, user_books: { user_id: 'me' } },
    error: null,
  });
  chain.single = chain.maybeSingle;
  for (const name of ['insert', 'update', 'delete', 'upsert'])
    chain[name] = (...args: unknown[]) => {
      writes(name, ...args);
      return chain;
    };
  const rpc = vi.fn(async () => ({ data: null, error: null }));
  vi.mocked(createSupabaseServerClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from: () => chain,
    rpc,
  } as never);
  return { writes, rpc };
}

const params = { params: Promise.resolve({ entry_id: ENTRY_ID }) };

const ROUTES: [string, string, (req: Request) => Promise<Response>][] = [
  ['friends/accept', 'POST', (r) => acceptFriend(r)],
  ['friends/cancel', 'DELETE', (r) => cancelFriend(r)],
  ['friends/decline', 'DELETE', (r) => declineFriend(r)],
  ['friends/remove', 'DELETE', (r) => removeFriend(r)],
  ['friends/search', 'POST', (r) => searchFriend(r as never)],
  ['friends/send', 'POST', (r) => sendFriend(r)],
  ['likes', 'POST', (r) => like(r)],
  ['comments', 'POST', (r) => comment(r)],
  ['entries/[entry_id]/edit', 'PATCH', (r) => editEntry(r as never, params)],
  ['entries/new', 'POST', (r) => newEntry(r)],
  ['books/new', 'POST', (r) => newBook(r)],
];

const BODIES: [string, string | undefined][] = [
  ['본문 없음', undefined],
  ['깨진 JSON', '{"entryId":'],
  ['JSON null', 'null'],
  ['배열', '[]'],
];

const request = (path: string, method: string, body: string | undefined) =>
  new Request(`https://www.readiary.net/api/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body,
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe.each(ROUTES)('%s', (path, method, call) => {
  it.each(BODIES)(
    '로그인한 사용자의 %s 요청은 500 대신 400으로 답하고 쓰지 않는다',
    async (_l, body) => {
      const { writes, rpc } = stub({ id: 'me' });
      const res = await call(request(path, method, body));
      expect(res.status).toBe(400);
      expect(writes).not.toHaveBeenCalled();
      expect(rpc).not.toHaveBeenCalled();
    }
  );

  it('로그인하지 않은 요청은 본문이 깨져 있어도 401로 답한다', async () => {
    stub(null);
    const res = await call(request(path, method, '{"entryId":'));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('session_expired');
  });
});
