import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const maybeSingle = vi.fn();
vi.mock('@/lib/account/admin', () => ({
  accountAdmin: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) }),
}));
import { getAnalyticsIdentity, getAnalyticsIdentityFor } from '../settings';

const client = (result: unknown) =>
  ({ rpc: vi.fn().mockResolvedValue(result) }) as unknown as SupabaseClient;

beforeEach(() => maybeSingle.mockReset());

describe('getAnalyticsIdentity', () => {
  it('maps the first RPC row', async () => {
    const id = await getAnalyticsIdentity(
      client({ data: [{ analytics_id: 'a-1', opted_out: true }], error: null })
    );
    expect(id).toEqual({ analyticsId: 'a-1', optedOut: true });
  });
  it('returns null on RPC error, empty data or a throw', async () => {
    expect(await getAnalyticsIdentity(client({ data: null, error: { message: 'x' } }))).toBeNull();
    expect(await getAnalyticsIdentity(client({ data: [], error: null }))).toBeNull();
    const throwing = {
      rpc: vi.fn().mockRejectedValue(new Error('net')),
    } as unknown as SupabaseClient;
    expect(await getAnalyticsIdentity(throwing)).toBeNull();
  });
});

describe('getAnalyticsIdentityFor', () => {
  it('reads the row for a user', async () => {
    maybeSingle.mockResolvedValue({ data: { analytics_id: 'a-2', opted_out: false }, error: null });
    expect(await getAnalyticsIdentityFor('user-1')).toEqual({
      analyticsId: 'a-2',
      optedOut: false,
    });
  });
  it('returns null when there is no row or on error', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await getAnalyticsIdentityFor('user-1')).toBeNull();
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await getAnalyticsIdentityFor('user-1')).toBeNull();
  });
});
