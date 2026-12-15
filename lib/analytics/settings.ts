import type { SupabaseClient } from '@supabase/supabase-js';
import { accountAdmin } from '@/lib/account/admin';

export type AnalyticsIdentity = { analyticsId: string; optedOut: boolean };

type Row = { analytics_id: string; opted_out: boolean };

function toIdentity(row: Row | null | undefined): AnalyticsIdentity | null {
  return row ? { analyticsId: row.analytics_id, optedOut: row.opted_out } : null;
}

/** 로그인한 사용자의 분석 식별자와 끄기 여부. 행이 없으면 만들고, 어떤 오류든 null이다. */
export async function getAnalyticsIdentity(
  supabase: SupabaseClient
): Promise<AnalyticsIdentity | null> {
  try {
    const { data, error } = await supabase.rpc('ensure_analytics_settings');
    if (error) return null;
    const row = (Array.isArray(data) ? data[0] : data) as Row | null | undefined;
    return toIdentity(row);
  } catch {
    return null;
  }
}

/** 서버 전용: 사용자 id로 분석 식별자를 읽는다. 탈퇴 유예 중이면 끈 것으로 돌려주고, 행이 없으면 만들지 않고 null이다. */
export async function getAnalyticsIdentityFor(userId: string): Promise<AnalyticsIdentity | null> {
  if (typeof window !== 'undefined') throw new Error('Server only');
  try {
    const { data, error } = await accountAdmin().rpc('get_analytics_identity_for', {
      p_user: userId,
    });
    if (error) return null;
    return toIdentity((Array.isArray(data) ? data[0] : data) as Row | null | undefined);
  } catch {
    return null;
  }
}
