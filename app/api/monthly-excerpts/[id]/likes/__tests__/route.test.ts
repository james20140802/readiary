import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { trackServer } from '@/lib/analytics/server';
import { POST } from '../route';

const excerptId = '30000000-0000-4000-8000-000000000030';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('@/lib/supabase/getServerUser', () => ({
  getServerUser: async () => ({ data: { user: { id: 'me' } }, error: null }),
}));
vi.mock('@/lib/analytics/server', () => ({ trackServer: vi.fn() }));
vi.mock('@/lib/notifications/notify', () => ({
  notifyMonthlyExcerptEvent: vi.fn(async () => {}),
  retractMonthlyExcerptLikeNotification: vi.fn(async () => {}),
}));

function stub({
  existing = null as { user_id: string } | null,
  insertError = null as { code: string } | null,
} = {}) {
  vi.mocked(createSupabaseServerClient).mockResolvedValue({
    rpc: async () => ({ data: true, error: null }),
    from: () => ({
      select: () => ({
        eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existing, error: null }) }) }),
      }),
      insert: async () => ({ error: insertError }),
      delete: () => ({
        eq: () => ({
          eq: () => ({ select: async () => ({ data: [{ user_id: 'me' }], error: null }) }),
        }),
      }),
    }),
  } as never);
}

const call = () =>
  POST(new Request('http://localhost/x', { method: 'POST' }), {
    params: Promise.resolve({ id: excerptId }),
  });

beforeEach(() => vi.mocked(trackServer).mockClear());

describe('like_added analytics (발췌집)', () => {
  it('새로 남길 때만 센다', async () => {
    stub();
    expect((await call()).status).toBe(200);
    expect(trackServer).toHaveBeenCalledTimes(1);
    expect(vi.mocked(trackServer).mock.calls[0][1]).toEqual({
      name: 'like_added',
      target: 'excerpt',
    });
    expect(vi.mocked(trackServer).mock.calls[0][2].dedupeKey).toMatch(/^like:excerpt:/);
  });

  it('취소, 동시에 두 번 눌러 이미 있는 경우, 실패는 세지 않는다', async () => {
    stub({ existing: { user_id: 'me' } });
    await call();
    stub({ insertError: { code: '23505' } });
    expect((await call()).status).toBe(200);
    stub({ insertError: { code: 'XX000' } });
    expect((await call()).status).toBe(500);
    expect(trackServer).not.toHaveBeenCalled();
  });
});
