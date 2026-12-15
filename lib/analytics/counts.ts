import type { SupabaseClient } from '@supabase/supabase-js';

/** 본인 행 수 — nth_book·nth_entry용. 어떤 실패든 null(그 이벤트는 보내지 않는다). */
async function head(query: PromiseLike<{ count: number | null; error: unknown }>) {
  try {
    const { count, error } = await query;
    return error || typeof count !== 'number' ? null : count;
  } catch {
    return null;
  }
}

export async function countMyBooks(supabase: SupabaseClient, userId: string) {
  try {
    return await head(
      supabase.from('user_books').select('id', { count: 'exact', head: true }).eq('user_id', userId)
    );
  } catch {
    return null;
  }
}

export async function countMyEntries(supabase: SupabaseClient, userId: string) {
  try {
    return await head(
      supabase
        .from('entries')
        .select('id, user_books!inner(user_id)', { count: 'exact', head: true })
        .eq('user_books.user_id', userId)
    );
  } catch {
    return null;
  }
}
