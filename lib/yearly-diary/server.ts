import { createSupabaseServerClient } from '@/lib/supabase/server';
import { MAX_DIARY_YEAR, MIN_DIARY_YEAR } from './model';
import type { DiaryShelfYear, DiaryYear } from './types';

// 해마다 일기장은 본문이라 불러오지 못하면 오류 화면이 받아야 한다. 빈 해로 삼키지 않고 던진다.
function fail(error: { code?: string }): never {
  console.error('Yearly diary unavailable:', error.code);
  throw new Error('yearly_diary_unavailable');
}

/** 기록이나 완독이 있는 해, 큰 해부터. 불러오지 못하면 throw. */
export async function fetchDiaryYears(): Promise<number[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('get_diary_years');
  if (error) fail(error);
  return ((data ?? []) as unknown as unknown[]).filter(
    (y): y is number =>
      typeof y === 'number' && Number.isInteger(y) && y >= MIN_DIARY_YEAR && y <= MAX_DIARY_YEAR
  );
}

/** 한 해의 연표. 불러오지 못하면 throw. */
export async function fetchDiaryYear(year: number): Promise<DiaryYear> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('get_diary_year', { p_year: year });
  if (error) fail(error);
  if (data === null || typeof data !== 'object') fail({ code: 'invalid_shape' });
  return data as unknown as DiaryYear;
}

function isShelfYear(v: unknown): v is DiaryShelfYear {
  if (v === null || typeof v !== 'object') return false;
  const y = v as Record<string, unknown>;
  return (
    typeof y.year === 'number' &&
    Number.isInteger(y.year) &&
    y.year >= MIN_DIARY_YEAR &&
    y.year <= MAX_DIARY_YEAR &&
    typeof y.bookCount === 'number' &&
    typeof y.sentenceCount === 'number' &&
    Array.isArray(y.covers)
  );
}

/** 프로필의 해 목록 — 해마다 권수·문장 수·표지 몇 장, 큰 해부터. 불러오지 못하면 throw. */
export async function fetchDiaryShelf(): Promise<DiaryShelfYear[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('get_diary_shelf');
  if (error) fail(error);
  return ((data ?? []) as unknown as unknown[]).filter(isShelfYear);
}
