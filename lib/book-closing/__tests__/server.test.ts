import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { fetchBookClosing } from '../server';

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));

const rpc = vi.fn();

beforeEach(() => {
  rpc.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(createSupabaseServerClient).mockResolvedValue({ rpc } as never);
});

describe('fetchBookClosing', () => {
  it('내 응답은 그대로 돌려주고 책 id로 부른다', async () => {
    const own = {
      mode: 'own',
      closing: { body: '글', isPrivate: false, createdAt: 'a', updatedAt: 'b' },
    };
    rpc.mockResolvedValue({ data: own, error: null });
    expect(await fetchBookClosing('b1')).toEqual(own);
    expect(rpc).toHaveBeenCalledWith('get_book_closing', { p_user_book_id: 'b1' });
  });

  it('친구 응답도 그대로', async () => {
    const friend = { mode: 'friend', closing: null };
    rpc.mockResolvedValue({ data: friend, error: null });
    expect(await fetchBookClosing('b1')).toEqual(friend);
  });

  it('볼 수 없으면 null', async () => {
    rpc.mockResolvedValue({ data: { mode: 'none' }, error: null });
    expect(await fetchBookClosing('b1')).toBeNull();
  });

  it('오류면 null이고 로그에는 코드만 남긴다', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: '덮으며 본문' } });
    expect(await fetchBookClosing('b1')).toBeNull();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('덮으며 본문');
  });
});
