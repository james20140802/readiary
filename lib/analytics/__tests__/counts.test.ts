import { describe, expect, it, vi } from 'vitest';
import { countMyBooks, countMyEntries } from '../counts';

function client(result: { count: number | null; error: unknown }) {
  const eq = vi.fn(async () => result);
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { supabase: { from } as never, from, select, eq };
}

describe('analytics counts', () => {
  it('내 책 수를 head 질의로 센다', async () => {
    const c = client({ count: 4, error: null });
    expect(await countMyBooks(c.supabase, 'u')).toBe(4);
    expect(c.from).toHaveBeenCalledWith('user_books');
    expect(c.select).toHaveBeenCalledWith('id', { count: 'exact', head: true });
    expect(c.eq).toHaveBeenCalledWith('user_id', 'u');
  });

  it('내 기록 수를 내 책에 속한 기록으로 센다', async () => {
    const c = client({ count: 7, error: null });
    expect(await countMyEntries(c.supabase, 'u')).toBe(7);
    expect(c.from).toHaveBeenCalledWith('entries');
    expect(c.eq).toHaveBeenCalledWith('user_books.user_id', 'u');
  });

  it('오류·빈 값·예외는 null', async () => {
    expect(await countMyBooks(client({ count: null, error: { code: 'x' } }).supabase, 'u')).toBe(
      null
    );
    expect(await countMyBooks(client({ count: null, error: null }).supabase, 'u')).toBe(null);
    const boom = {
      from: () => {
        throw new Error('x');
      },
    } as never;
    expect(await countMyEntries(boom, 'u')).toBe(null);
  });
});
