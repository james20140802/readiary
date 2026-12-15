import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { trackServer } from '@/lib/analytics/server';
import { POST } from '../route';

const excerptId = '30000000-0000-4000-8000-000000000030';
const clientId = '40000000-0000-4000-8000-000000000040';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('@/lib/supabase/getServerUser', () => ({
  getServerUser: async () => ({ data: { user: { id: 'me' } }, error: null }),
}));
vi.mock('@/lib/analytics/server', () => ({ trackServer: vi.fn() }));
vi.mock('@/lib/notifications/notify', () => ({
  notifyMonthlyExcerptEvent: vi.fn(async () => {}),
}));

function stub({
  inserted = { id: 'comment-9' } as Record<string, unknown> | null,
  insertError = null as { code: string } | null,
  existing = null as Record<string, unknown> | null,
} = {}) {
  vi.mocked(createSupabaseServerClient).mockResolvedValue({
    rpc: async () => ({ data: true, error: null }),
    from: () => ({
      insert: () => ({
        select: () => ({ single: async () => ({ data: inserted, error: insertError }) }),
      }),
      select: () => ({
        eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existing, error: null }) }) }),
      }),
    }),
  } as never);
}

const call = (body: unknown) =>
  POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: excerptId }),
  });

beforeEach(() => vi.mocked(trackServer).mockClear());

describe('comment_added analytics (발췌집)', () => {
  it('새 댓글만 센다', async () => {
    stub();
    expect((await call({ content: '좋다' })).status).toBe(200);
    expect(trackServer).toHaveBeenCalledWith(
      'me',
      { name: 'comment_added', target: 'excerpt' },
      { dedupeKey: 'comment:comment-9' }
    );
  });

  it('재시도로 돌려받은 기존 댓글과 실패는 세지 않는다', async () => {
    stub({
      inserted: null,
      insertError: { code: '23505' },
      existing: { excerpt_id: excerptId, parent_id: null, content: '좋다' },
    });
    expect((await call({ content: '좋다', client_comment_id: clientId })).status).toBe(200);
    stub({ inserted: null, insertError: { code: 'XX000' } });
    expect((await call({ content: '좋다' })).status).toBe(500);
    expect(trackServer).not.toHaveBeenCalled();
  });
});
