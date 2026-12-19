import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isFriendWith } from '../isFriendWith';
import { fetchFriendEntryDetail } from '../fetchFriendEntryDetail';

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(),
}));

vi.mock('../isFriendWith', () => ({
  isFriendWith: vi.fn(),
}));

/** 주소의 친구(target-1)와 기록의 주인이 다르면 열지 않는다 — RLS는 내가 볼 수 있는 다른 친구의 기록도 돌려준다 */
function buildSupabaseStub(entryOwnerId: string) {
  const profileSingle = vi.fn().mockResolvedValue({
    data: { id: 'target-1', nickname: 'friend', tag: '0001' },
    error: null,
  });
  const profilesSelect = vi.fn().mockReturnValue({
    eq: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: profileSingle }) }),
  });

  const entrySingle = vi.fn().mockResolvedValue({
    data: {
      id: 'entry-1',
      note: null,
      quote: '문장',
      from_page: null,
      to_page: null,
      date: '2026-12-01',
      created_at: '2026-12-01T00:00:00Z',
      user_book_id: 'ub-1',
      is_private: false,
      user_books: { user_id: entryOwnerId, book_id: 'b-1', books: { id: 'b-1', title: '책' } },
      likes: [],
      comments: [{ count: 0 }],
    },
    error: null,
  });
  const entriesSelect = vi.fn().mockReturnValue({
    eq: vi.fn().mockReturnValue({ single: entrySingle }),
  });

  const from = vi.fn((table: string) => {
    if (table === 'profiles') return { select: profilesSelect };
    if (table === 'entries') return { select: entriesSelect };
    throw new Error(`unexpected table ${table}`);
  });
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: 'me' } }, error: null });
  return { auth: { getUser }, from };
}

describe('친구 기록 상세의 주인 확인', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('주소의 친구가 쓴 기록이면 연다', async () => {
    vi.mocked(createSupabaseServerClient).mockResolvedValue(buildSupabaseStub('target-1') as never);
    vi.mocked(isFriendWith).mockResolvedValue(true);

    const detail = await fetchFriendEntryDetail('friend', '0001', 'entry-1');
    expect(detail?.entry.entry.id).toBe('entry-1');
    expect(detail?.profile.id).toBe('target-1');
  });

  it('다른 친구의 기록 id면 null', async () => {
    vi.mocked(createSupabaseServerClient).mockResolvedValue(
      buildSupabaseStub('other-friend') as never
    );
    vi.mocked(isFriendWith).mockResolvedValue(true);

    await expect(fetchFriendEntryDetail('friend', '0001', 'entry-1')).resolves.toBeNull();
  });
});
