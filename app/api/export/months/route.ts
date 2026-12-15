import { NextResponse } from 'next/server';
import { unauthorized } from '@/lib/api/auth';
import { getServerUser } from '@/lib/supabase/getServerUser';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { exportHeaders } from '@/lib/export/server';

/** 기록이나 덮으며가 있는 달 — 최신 달 먼저, 개수만 */
export async function GET() {
  const {
    data: { user },
    error: authError,
  } = await getServerUser();
  if (authError || !user) return unauthorized(exportHeaders);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('get_entry_months');
  if (error) {
    console.error('Entry months unavailable:', error.code);
    return NextResponse.json(
      { error: '기록이 있는 달을 불러오지 못했어요.' },
      { status: 500, headers: exportHeaders }
    );
  }
  return NextResponse.json(
    {
      // closing_count가 없는 옛 함수(마이그레이션 적용 전)에서도 기록 달은 그대로 고를 수 있다
      months: (data ?? []).map((row) => ({
        month: row.month,
        entryCount: row.entry_count,
        closingCount: row.closing_count ?? 0,
      })),
    },
    { headers: exportHeaders }
  );
}
