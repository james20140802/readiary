import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPPORT_EMAIL } from './contact';
import { noticeEmail } from './copyrightReport';

export type NoticeResult = 'sent' | 'none' | 'disabled' | 'failed' | 'deferred';

/** 알림 메일 설정 — 없으면 운영자가 신고를 알 수 없으므로 폼은 신고를 받지 않는다 */
export function noticeConfig(): { key: string; from: string } | null {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.REPORT_EMAIL_FROM ?? process.env.EMAIL_MARKETING_FROM;
  return key && from && SUPPORT_EMAIL ? { key, from } : null;
}

/** 서버 전용 클라이언트 — 신고 표와 함수는 service_role만 쓴다 */
export function copyrightAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * 새 저작권 신고가 있으면 운영자에게 알림 메일을 보낸다 — 하루(KST) 한 통까지.
 * 신고를 받은 직후와 매일 도는 정기 작업(/api/cron/account-deletion)이 부른다. 오늘 이미 보냈으면
 * 그 뒤의 신고는 다음 날 정기 작업이 알린다. 메일에는 건수만 넣고, 보내지 못하면 차지한 알림을 되돌린다.
 */
export async function sendCopyrightNotice(
  db: SupabaseClient,
  timeoutMs = 15_000
): Promise<NoticeResult> {
  const config = noticeConfig();
  if (!config) return 'disabled';
  const { key, from } = config;

  const { data, error } = await db.rpc('claim_copyright_notice');
  if (error) return 'failed';
  const claim = (Array.isArray(data) ? data[0] : data) as
    | { notice_day: string; report_count: number }
    | null
    | undefined;
  const count = claim?.report_count ?? 0;
  if (!claim || count <= 0) return 'none';

  const { subject, text } = noticeEmail(count);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [SUPPORT_EMAIL], subject, text }),
    });
    if (!response.ok) throw new Error('send failed');
  } catch {
    // 자정을 넘겨도 차지한 그날의 알림만 되돌린다. 되돌리기마저 실패하면 10분 뒤 다음 차지가 되돌린다.
    await db.rpc('release_copyright_notice', { p_day: claim.notice_day });
    return 'failed';
  }
  // 보냈다고 확인한다. 확인하지 못하면 10분 뒤 다시 보낼 수 있다(빠지느니 두 번 가는 쪽).
  await db.rpc('confirm_copyright_notice', { p_day: claim.notice_day });
  return 'sent';
}
