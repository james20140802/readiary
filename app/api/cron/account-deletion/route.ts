import { timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accountAdmin } from '@/lib/account/admin';
import { processAnalyticsDeletionQueue } from '@/lib/analytics/deletion';
import { sendCopyrightNotice } from '@/lib/legal/copyrightNotice';

export const runtime = 'nodejs';
export const maxDuration = 60;

const BUCKET = 'profiles';
const PAGE = 100;
/** 한 번에 잡는 계정 수. 다 못 끝낸 계정은 다음 실행이 다시 잡는다. */
const ACCOUNT_PURGE_BATCH = 50;
/** 이 시간이 지나면 새 계정을 시작하지 않는다 — 시작한 계정은 maxDuration(60초) 안에 끝낼 여유를 둔다. */
const ACCOUNT_PURGE_TIME_BUDGET_MS = 45_000;
/**
 * 저작권 신고 알림은 시작부터 이 시각 전에만 시작한다 — 알림을 차지한 뒤 보내고(최대 NOTICE_SEND_TIMEOUT_MS)
 * 실패하면 되돌릴 시간을 maxDuration 안에 남긴다. 늦으면 다음 실행이나 다음 접수가 보낸다.
 */
const NOTICE_START_BUDGET_MS = 35_000;
const NOTICE_SEND_TIMEOUT_MS = 10_000;
/** 분석 삭제 요청은 시작부터 이 시각까지만 — maxDuration(60초) 전에 정리(prune)와 응답에 10초를 남긴다. */
const ANALYTICS_TIME_BUDGET_MS = 50_000;

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** 폴더 아래 모든 파일 경로를 모은다. 지우면서 훑으면 오프셋이 밀리므로 먼저 전부 모은다. */
async function collectPaths(db: SupabaseClient, prefix: string, out: string[]): Promise<boolean> {
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage.from(BUCKET).list(prefix, { limit: PAGE, offset });
    if (error) return false;
    for (const entry of data ?? []) {
      // id가 없으면 하위 폴더다.
      if (entry.id) out.push(`${prefix}/${entry.name}`);
      else if (!(await collectPaths(db, `${prefix}/${entry.name}`, out))) return false;
    }
    if ((data?.length ?? 0) < PAGE) return true;
  }
}

async function removeFiles(db: SupabaseClient, uid: string): Promise<boolean> {
  const paths: string[] = [];
  if (!(await collectPaths(db, uid, paths))) return false;
  for (let i = 0; i < paths.length; i += PAGE) {
    const batch = paths.slice(i, i + PAGE);
    const { data, error } = await db.storage.from(BUCKET).remove(batch);
    // 실제로 지워졌는지 확인한다.
    if (error || data?.length !== batch.length) return false;
  }
  return true;
}

type Outcome = 'purged' | 'failed' | 'skipped';

async function purgeUser(db: SupabaseClient, uid: string): Promise<Outcome> {
  // 시도 시각을 먼저 남긴다. 다음 claim은 시도하지 않은·오래전에 시도한 계정부터 잡으므로
  // 계속 실패하는 계정이 앞자리를 차지해 다른 계정을 막지 않는다.
  const { error: markError } = await db.rpc('mark_account_purge_attempt', { p_user: uid });
  if (markError) return 'failed';
  if (!(await removeFiles(db, uid))) return 'failed';
  // claim의 행 잠금은 RPC 호출을 넘어 유지되지 않는다. 그 사이 복구됐다면 지우지 않는다.
  const { data: still, error: checkError } = await db
    .from('account_deletions')
    .select('user_id')
    .eq('user_id', uid)
    .lte('purge_after', new Date().toISOString())
    .maybeSingle();
  if (checkError) return 'failed';
  if (!still) return 'skipped';
  // 계정 행은 auth 사용자 삭제와 함께 연쇄 삭제되어 다시 집계되지 않는다.
  // 그러므로 완료 기록(upsert라 재시도해도 안전)을 먼저 남기고 사용자를 지운다.
  const { error: recordError } = await db.rpc('record_account_purge', { p_user: uid });
  if (recordError) return 'failed';
  // 사용자 행이 사라지면 분석 식별자와의 연결도 끊기므로, 그 전에 식별자를 큐에 남긴다(멱등).
  const { error: enqueueError } = await db.rpc('enqueue_analytics_deletion', { p_user: uid });
  if (enqueueError) return 'failed';
  const { error: deleteError } = await db.auth.admin.deleteUser(uid);
  // 이미 없는 사용자(404)는 삭제된 것으로 본다. 다른 오류는 다음 실행에서 다시 집계해 재시도한다.
  const err = deleteError as { status?: number; code?: string } | null;
  if (deleteError && err?.status !== 404 && err?.code !== 'user_not_found') return 'failed';
  return 'purged';
}

export async function GET(request: Request) {
  const expected = Buffer.from(process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : '');
  const actual = Buffer.from(request.headers.get('authorization') ?? '');
  if (!expected.length || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return reply({ error: 'Unauthorized' }, 401);

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)
    return reply({ enabled: false }, 503);
  const db = accountAdmin();
  const startedAt = performance.now();
  let purged = 0;
  let failed = 0;
  let deferred = 0;

  const { data: due, error: claimError } = await db.rpc('claim_due_account_deletions', {
    p_limit: ACCOUNT_PURGE_BATCH,
  });
  if (claimError) failed += 1;
  const claimed = (due ?? []) as string[];
  for (const [index, uid] of claimed.entries()) {
    // 시간이 모자라면 남은 계정은 시작하지 않는다. 신청 행이 그대로라 다음 실행이 다시 잡는다(실패가 아니다).
    if (performance.now() - startedAt > ACCOUNT_PURGE_TIME_BUDGET_MS) {
      deferred = claimed.length - index;
      break;
    }
    let outcome: Outcome;
    try {
      outcome = await purgeUser(db, uid);
    } catch {
      outcome = 'failed';
    }
    if (outcome === 'purged') purged += 1;
    else if (outcome === 'failed') failed += 1;
  }

  // 아직 알리지 않은 저작권 신고가 있으면 운영자에게 알린다(하루 한 통). 계정 삭제 결과와 따로 센다.
  let copyrightNotice: string = 'deferred';
  if (performance.now() - startedAt < NOTICE_START_BUDGET_MS) {
    try {
      copyrightNotice = await sendCopyrightNotice(db, NOTICE_SEND_TIMEOUT_MS);
    } catch {
      copyrightNotice = 'failed';
    }
  }

  // 분석 기록 삭제 요청은 남은 시간 안에서 처리한다. 계정 삭제 결과와 분리해 따로 센다.
  let analyticsFailed = 0;
  try {
    const remaining = ANALYTICS_TIME_BUDGET_MS - (performance.now() - startedAt);
    analyticsFailed = (await processAnalyticsDeletionQueue(db, remaining)).failed;
  } catch {
    analyticsFailed = 1;
  }

  // 정리는 삭제 결과와 무관하게 실행한다.
  const { data: prunedCount, error: pruneError } = await db.rpc('prune_account_purges');
  if (pruneError) failed += 1;
  const pruned = typeof prunedCount === 'number' ? prunedCount : 0;

  return reply(
    {
      purged,
      failed,
      pruned,
      deferred,
      analytics_failed: analyticsFailed,
      copyright_notice: copyrightNotice,
    },
    failed > 0 ? 500 : 200
  );
}
