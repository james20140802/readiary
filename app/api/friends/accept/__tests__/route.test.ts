import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { trackServer } from '@/lib/analytics/server';
import { POST } from '../route';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('@/lib/analytics/server', () => ({ trackServer: vi.fn() }));
vi.mock('@/lib/notifications/notify', () => ({
  notifyFriendEvent: vi.fn(async () => {}),
  retractFriendRequestNotification: vi.fn(async () => {}),
}));

function stub({
  user = { id: 'me' } as { id: string } | null,
  data = [{ id: 'friendship-1' }] as unknown[] | null,
  error = null as { message: string } | null,
} = {}) {
  const query: Record<string, unknown> = {};
  query.update = () => query;
  query.eq = () => query;
  query.select = async () => ({ data, error });
  vi.mocked(createSupabaseServerClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user } }) },
    from: () => query,
  } as never);
}

const request = () =>
  new Request('http://localhost/api/friends/accept', {
    method: 'POST',
    body: JSON.stringify({ friendId: 'other' }),
  });

beforeEach(() => vi.mocked(trackServer).mockClear());

describe('friend_added analytics', () => {
  it('수락하면 두 사람에게 각각 한 번씩 센다', async () => {
    stub();
    expect((await POST(request())).status).toBe(200);
    expect(trackServer).toHaveBeenCalledTimes(2);
    expect(trackServer).toHaveBeenCalledWith(
      'me',
      { name: 'friend_added' },
      { dedupeKey: 'friend:friendship-1:me' }
    );
    expect(trackServer).toHaveBeenCalledWith(
      'other',
      { name: 'friend_added' },
      { dedupeKey: 'friend:friendship-1:other', requestSignal: false }
    );
  });

  it('대기 중인 요청이 없거나 실패하면 세지 않는다', async () => {
    stub({ data: [] });
    expect((await POST(request())).status).toBe(409);
    stub({ error: { message: 'x' } });
    expect((await POST(request())).status).toBe(500);
    stub({ user: null });
    expect((await POST(request())).status).toBe(401);
    expect(trackServer).not.toHaveBeenCalled();
  });
});
