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

const db = {
  from: (t: string) => {
    m.table(t);
    return {
      select: () => ({ order: (...a: unknown[]) => (m.order(...a), { limit: m.limit }) }),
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
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('processAnalyticsDeletionQueue', () => {
  it('asks PostHog to delete the person and events, then drops the row on 2xx', async () => {
    const r = await processAnalyticsDeletionQueue(db, 10_000);
    expect(r).toEqual({ deleted: 2, failed: 0 });
    expect(m.table).toHaveBeenCalledWith('analytics_deletion_queue');
    expect(m.order).toHaveBeenCalledWith('requested_at', { ascending: true });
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
});
