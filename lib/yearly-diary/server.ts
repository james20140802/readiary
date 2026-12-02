import { createSupabaseServerClient } from '@/lib/supabase/server';
import { MAX_DIARY_YEAR, MIN_DIARY_YEAR } from './model';
import type { DiaryYear } from './types';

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
