import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { BookClosing } from './types';

/**
 * 책 상세에 놓을 덮으며. 곁다리라 불러오지 못해도 화면을 막지 않는다 —
 * 오류 코드만 로그에 남기고 null. 볼 수 없는 책도 null.
 */
export async function fetchBookClosing(userBookId: string): Promise<BookClosing | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('get_book_closing', { p_user_book_id: userBookId });
  if (error) {
    console.error('Book closing unavailable:', error.code);
    return null;
  }
  const mode = (data as { mode?: string } | null)?.mode;
  return mode === 'own' || mode === 'friend' ? (data as unknown as BookClosing) : null;
}
