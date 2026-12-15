import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { processAnalyticsDeletionQueue } from '../deletion';

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';

const m = vi.hoisted(() => ({
  limit: vi.fn(),
  del: vi.fn(),
  upd: vi.fn(),
  table: vi.fn(),
  order: vi.fn(),
}));

type Ordered = { order: (...a: unknown[]) => Ordered; limit: typeof m.limit };
const ordered: Ordered = {
  order: (...a: unknown[]) => (m.order(...a), ordered),
  limit: m.limit,
};

const db = {
  from: (t: string) => {
    m.table(t);
    return {
      select: () => ordered,
      delete: () => ({ eq: (c: string, v: string) => m.del(c, v) }),
      update: (patch: unknown) => ({ eq: (c: string, v: string) => m.upd(patch, c, v) }),
    };
  },
} as unknown as SupabaseClient;

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv('POSTHOG_PERSONAL_API_KEY', 'phx_test');
  vi.stubEnv('POSTHOG_PROJECT_ID', '123');
  vi.stubGlobal('fetch', fetchMock);
  [m.limit, m.del, m.upd, m.table, m.order, fetchMock].forEach((f) => f.mockReset());
  m.limit.mockResolvedValue({
    data: [
      { analytics_id: A, attempts: 0 },
      { analytics_id: B, attempts: 2 },
    ],
    error: null,
  });
  m.del.mockResolvedValue({ error: null });
  m.upd.mockResolvedValue({ error: null });
  // 실제 fetch처럼 부를 때마다 새 응답을 준다(본문은 한 번만 읽을 수 있다)
  fetchMock.mockImplementation(async () => new Response('{}', { status: 200 }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('processAnalyticsDeletionQueue', () => {
  it('asks PostHog to delete the person and events, then drops the row on 2xx', async () => {
    const r = await processAnalyticsDeletionQueue(db, 10_000);
    expect(r).toEqual({ deleted: 2, failed: 0 });
    expect(m.table).toHaveBeenCalledWith('analytics_deletion_queue');
    expect(m.order.mock.calls).toEqual([
      ['attempts', { ascending: true }],
      ['requested_at', { ascending: true }],
    ]);
    expect(m.limit).toHaveBeenCalledWith(50);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://eu.posthog.com/api/projects/123/persons/bulk_delete/');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer phx_test');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body)).toEqual({ distinct_ids: [A], delete_events: true });
    expect(m.del).toHaveBeenCalledWith('analytics_id', A);
    expect(m.del).toHaveBeenCalledWith('analytics_id', B);
  });

  it('keeps the row and records attempts and status on a 500', async () => {
    fetchMock.mockResolvedValue(new Response('no', { status: 500 }));
    const r = await processAnalyticsDeletionQueue(db, 10_000);
    expect(r).toEqual({ deleted: 0, failed: 2 });
    expect(m.del).not.toHaveBeenCalled();
    expect(m.upd).toHaveBeenCalledWith({ attempts: 1, last_error_code: '500' }, 'analytics_id', A);
    expect(m.upd).toHaveBeenCalledWith({ attempts: 3, last_error_code: '500' }, 'analytics_id', B);
  });

  it('treats a network error as a failure without leaking details', async () => {
    fetchMock.mockRejectedValue(new Error(`boom ${A}`));
    const r = await processAnalyticsDeletionQueue(db, 10_000);
    expect(r).toEqual({ deleted: 0, failed: 2 });
    expect(m.upd).toHaveBeenCalledWith(
      { attempts: 1, last_error_code: 'network' },
      'analytics_id',
      A
    );
  });

  it('does nothing without the key or project id', async () => {
    vi.stubEnv('POSTHOG_PERSONAL_API_KEY', '');
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 0, failed: 0 });
    vi.stubEnv('POSTHOG_PERSONAL_API_KEY', 'k');
    vi.stubEnv('POSTHOG_PROJECT_ID', '');
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 0, failed: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(m.table).not.toHaveBeenCalled();
  });

  it('does nothing when the budget is already spent', async () => {
    expect(await processAnalyticsDeletionQueue(db, 0)).toEqual({ deleted: 0, failed: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('counts a queue read failure as failed', async () => {
    m.limit.mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 0, failed: 1 });
  });

  it('counts a row delete failure after a 2xx as failed (retried next run)', async () => {
    m.del.mockResolvedValue({ error: { message: 'x' } });
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 0, failed: 2 });
  });

  it('keeps the row with the status on a 4xx and moves on', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('bad', { status: 400 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 1, failed: 1 });
    expect(m.upd).toHaveBeenCalledWith({ attempts: 1, last_error_code: '400' }, 'analytics_id', A);
    expect(m.del).toHaveBeenCalledWith('analytics_id', B);
  });

  it('keeps the row as partial when PostHog accepts but reports deletion errors', async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({ persons_queued_for_deletion: 0, deletion_errors: [{ error: 'x' }] }),
          { status: 202 }
        )
    );
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 0, failed: 2 });
    expect(m.del).not.toHaveBeenCalled();
    expect(m.upd).toHaveBeenCalledWith(
      { attempts: 1, last_error_code: 'partial' },
      'analytics_id',
      A
    );
    expect(m.upd).toHaveBeenCalledWith(
      { attempts: 3, last_error_code: 'partial' },
      'analytics_id',
      B
    );
  });

  it('drops the row when PostHog queued it or had nobody to delete', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ persons_queued_for_deletion: 1, deletion_errors: [] }), {
          status: 202,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ persons_queued_for_deletion: 0 }), { status: 202 })
      );
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 2, failed: 0 });
  });

  it('keeps the row as bad_response when a 2xx body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 200 }));
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 0, failed: 2 });
    expect(m.upd).toHaveBeenCalledWith(
      { attempts: 1, last_error_code: 'bad_response' },
      'analytics_id',
      A
    );
  });

  it.each([401, 403])('stops at %i (bad key) and leaves the rest untouched', async (status) => {
    fetchMock.mockResolvedValue(new Response('no', { status }));
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 0, failed: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(m.upd).toHaveBeenCalledTimes(1);
    expect(m.upd).toHaveBeenCalledWith(
      { attempts: 1, last_error_code: String(status) },
      'analytics_id',
      A
    );
  });

  it('stops starting new rows when the budget runs out mid-loop', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    fetchMock.mockImplementation(async () => {
      now += 6_000;
      return new Response('{}', { status: 200 });
    });
    expect(await processAnalyticsDeletionQueue(db, 5_000)).toEqual({ deleted: 1, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(m.upd).not.toHaveBeenCalled();
  });

  it('still sends the request when the remaining budget has fractional milliseconds', async () => {
    const times = [0, 45_000.1]; // 시작 → 첫 행: 남은 시간 4999.9ms
    vi.spyOn(performance, 'now').mockImplementation(() => times.shift() ?? 45_000.1);
    m.limit.mockResolvedValue({ data: [{ analytics_id: A, attempts: 0 }], error: null });
    expect(await processAnalyticsDeletionQueue(db, 50_000)).toEqual({ deleted: 1, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('handles at most 50 rows per run', async () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({
      analytics_id: `id-${i}`,
      attempts: 0,
    }));
    m.limit.mockResolvedValue({ data: rows, error: null });
    expect(await processAnalyticsDeletionQueue(db, 60_000)).toEqual({ deleted: 50, failed: 0 });
    expect(m.limit).toHaveBeenCalledWith(50);
    expect(fetchMock).toHaveBeenCalledTimes(50);
  });

  it('warns without ids when a row has failed 10 times', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    m.limit.mockResolvedValue({ data: [{ analytics_id: A, attempts: 9 }], error: null });
    fetchMock.mockResolvedValue(new Response('no', { status: 500 }));
    await processAnalyticsDeletionQueue(db, 10_000);
    expect(warn).toHaveBeenCalledWith('analytics_deletion_stuck', { attempts: 10 });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(A);
  });

  it('counts a failed attempts update as a failure too', async () => {
    m.limit.mockResolvedValue({ data: [{ analytics_id: A, attempts: 0 }], error: null });
    fetchMock.mockResolvedValue(new Response('no', { status: 500 }));
    m.upd.mockResolvedValue({ error: { message: 'x' } });
    expect(await processAnalyticsDeletionQueue(db, 10_000)).toEqual({ deleted: 0, failed: 2 });
  });
});
