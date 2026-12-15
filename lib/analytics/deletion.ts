import type { SupabaseClient } from '@supabase/supabase-js';

const QUEUE = 'analytics_deletion_queue';
const BATCH = 50;
/** 한 요청이 멈춰도 크론 예산을 다 쓰지 않도록 요청마다 거는 제한. */
const REQUEST_TIMEOUT_MS = 8_000;
/** 이만큼 실패한 행은 사람이 봐야 한다 — 식별자 없이 로그에 남긴다. */
const STUCK_ATTEMPTS = 10;

type Row = { analytics_id: string; attempts: number };

/** 한 행의 요청 결과 — code가 null이면 삭제 요청이 받아들여졌다. */
type Outcome = { code: string | null; stop: boolean };

/**
 * PostHog bulk_delete의 응답을 판정한다. 2xx(보통 202)여도 `deletion_errors`가 있으면 실패다.
 * `persons_queued_for_deletion`이 0이고 오류가 없으면 지울 사람이 없는 것(식별된 적 없는 ID)이라 끝난 것으로 본다.
 * 401·403은 키 문제라 남은 행도 같은 결과일 것이므로 이번 실행을 멈춘다.
 */
async function judge(res: Response): Promise<Outcome> {
  if (res.status === 401 || res.status === 403) return { code: String(res.status), stop: true };
  if (!res.ok) return { code: String(res.status), stop: false };
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { code: 'bad_response', stop: false };
  }
  if (typeof body !== 'object' || body === null) return { code: 'bad_response', stop: false };
  const errors = (body as { deletion_errors?: unknown }).deletion_errors;
  if (Array.isArray(errors) && errors.length > 0) return { code: 'partial', stop: false };
  return { code: null, stop: false };
}

/**
 * 탈퇴한 독자의 분석 식별자에 대해 PostHog에 사람·이벤트 삭제를 요청한다.
 * 받아들여지면 큐에서 지우고, 아니면 시도 횟수와 오류 코드만 남겨 다음 실행이 다시 시도한다.
 * 적게 시도한 행부터 처리해 계속 실패하는 행이 다른 행을 막지 않게 한다.
 * 키나 프로젝트 ID가 없으면 아무것도 하지 않는다. 키·식별자는 기록하지 않는다.
 *
 * `failed`는 실패한 작업 수다 — 삭제 요청 실패와, 그 뒤 큐 행을 지우거나 고치지 못한 것을 따로 센다.
 * 시간이 모자라거나 401·403으로 멈춰 시도하지 않은 행은 세지 않는다(다음 실행이 이어서 처리한다).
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
    .order('attempts', { ascending: true })
    .order('requested_at', { ascending: true })
    .limit(BATCH);
  if (error) return { deleted: 0, failed: 1 };

  let deleted = 0;
  let failed = 0;
  for (const row of (data ?? []) as Row[]) {
    // AbortSignal.timeout은 정수만 받는다(소수면 RangeError로 요청 전에 실패한다)
    const remaining = Math.floor(budgetMs - (performance.now() - startedAt));
    if (remaining <= 0) break;

    let outcome: Outcome;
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
      outcome = await judge(res);
    } catch (e) {
      const timedOut = e instanceof Error && e.name === 'TimeoutError';
      outcome = { code: timedOut ? 'timeout' : 'network', stop: false };
    }

    if (outcome.code === null) {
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
    const attempts = row.attempts + 1;
    const { error: updError } = await db
      .from(QUEUE)
      .update({ attempts, last_error_code: outcome.code })
      .eq('analytics_id', row.analytics_id);
    if (updError) failed += 1;
    if (attempts >= STUCK_ATTEMPTS) console.warn('analytics_deletion_stuck', { attempts });
    if (outcome.stop) break;
  }
  return { deleted, failed };
}
