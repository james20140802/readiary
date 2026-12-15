import type { SupabaseClient } from '@supabase/supabase-js';

const QUEUE = 'analytics_deletion_queue';
const BATCH = 50;
/** 한 요청이 멈춰도 크론 예산을 다 쓰지 않도록 요청마다 거는 제한. */
const REQUEST_TIMEOUT_MS = 8_000;

/**
 * 탈퇴한 독자의 분석 식별자에 대해 PostHog에 사람·이벤트 삭제를 요청한다.
 * 2xx면 큐에서 지우고, 아니면 시도 횟수와 HTTP 상태만 남겨 다음 실행이 다시 시도한다.
 * 키나 프로젝트 ID가 없으면 아무것도 하지 않는다. 키·식별자는 기록하지 않는다.
 */
export async function processAnalyticsDeletionQueue(
  db: SupabaseClient,
  budgetMs: number
): Promise<{ deleted: number; failed: number }> {
  const key = process.env.POSTHOG_PERSONAL_API_KEY;
  const project = process.env.POSTHOG_PROJECT_ID;
  if (!key || !project || budgetMs <= 0) return { deleted: 0, failed: 0 };

  const startedAt = performance.now();
  const { data, error } = await db
    .from(QUEUE)
    .select('analytics_id, attempts')
    .order('requested_at', { ascending: true })
    .limit(BATCH);
  if (error) return { deleted: 0, failed: 1 };

  let deleted = 0;
  let failed = 0;
  for (const row of (data ?? []) as { analytics_id: string; attempts: number }[]) {
    const remaining = budgetMs - (performance.now() - startedAt);
    // 시간이 모자라면 남은 행은 다음 실행이 이어서 처리한다(실패가 아니다).
    if (remaining <= 0) break;

    let code: string | null = null;
    try {
      const res = await fetch(
        `https://eu.posthog.com/api/projects/${encodeURIComponent(project)}/persons/bulk_delete/`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ distinct_ids: [row.analytics_id], delete_events: true }),
          signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, remaining)),
        }
      );
      if (!res.ok) code = String(res.status);
    } catch (e) {
      code = e instanceof Error && e.name === 'TimeoutError' ? 'timeout' : 'network';
    }

    if (code === null) {
      const { error: delError } = await db
        .from(QUEUE)
        .delete()
        .eq('analytics_id', row.analytics_id);
      // 행이 남아도 같은 요청을 다시 보내는 것은 안전하다.
      if (delError) failed += 1;
      else deleted += 1;
      continue;
    }
    failed += 1;
    await db
      .from(QUEUE)
      .update({ attempts: row.attempts + 1, last_error_code: code })
      .eq('analytics_id', row.analytics_id);
  }
  return { deleted, failed };
}
