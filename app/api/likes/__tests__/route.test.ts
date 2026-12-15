import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { trackServer } from '@/lib/analytics/server';
import { POST } from '../route';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('@/lib/analytics/server', () => ({ trackServer: vi.fn() }));
vi.mock('@/lib/notifications/notify', () => ({
  notifyEntryEvent: vi.fn(async () => {}),
  retractLikeNotification: vi.fn(async () => {}),
}));

function stub({
  existing = null as { id: string } | null,
  insertError = null as { message: string } | null,
  deleteError = null as { message: string } | null,
} = {}) {
  const from = vi.fn(() => ({
    select: () => ({
      eq: () => ({ eq: () => ({ single: async () => ({ data: existing, error: null }) }) }),
    }),
    insert: async () => ({ error: insertError }),
    delete: () => ({ eq: async () => ({ error: deleteError }) }),
  }));
  vi.mocked(createSupabaseServerClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: 'me' } }, error: null }) },
    from,
  } as never);
}

const request = () =>
  new Request('http://localhost/api/likes', {
    method: 'POST',
    body: JSON.stringify({ entryId: 'entry-1' }),
  });

beforeEach(() => vi.mocked(trackServer).mockClear());

describe('like_added analytics (기록)', () => {
  it('좋아요를 새로 남길 때만 센다', async () => {
    stub();
    expect((await POST(request())).status).toBe(200);
    expect(trackServer).toHaveBeenCalledTimes(1);
    expect(vi.mocked(trackServer).mock.calls[0][0]).toBe('me');
    expect(vi.mocked(trackServer).mock.calls[0][1]).toEqual({
      name: 'like_added',
      target: 'entry',
    });
    expect(vi.mocked(trackServer).mock.calls[0][2].dedupeKey).toMatch(/^like:entry:/);
  });

  it('취소와 실패는 세지 않는다', async () => {
    stub({ existing: { id: 'like-1' } });
    expect((await POST(request())).status).toBe(200);
    stub({ insertError: { message: 'x' } });
    expect((await POST(request())).status).toBe(500);
    expect(trackServer).not.toHaveBeenCalled();
  });
});
