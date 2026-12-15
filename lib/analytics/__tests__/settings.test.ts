import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const adminRpc = vi.fn();
vi.mock('@/lib/account/admin', () => ({ accountAdmin: () => ({ rpc: adminRpc }) }));
import { getAnalyticsIdentity, getAnalyticsIdentityFor } from '../settings';

const client = (result: unknown) =>
  ({ rpc: vi.fn().mockResolvedValue(result) }) as unknown as SupabaseClient;

beforeEach(() => adminRpc.mockReset());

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
  it('asks the service-role RPC for exactly that user', async () => {
    adminRpc.mockResolvedValue({ data: [{ analytics_id: 'a-2', opted_out: false }], error: null });
    expect(await getAnalyticsIdentityFor('user-1')).toEqual({
      analyticsId: 'a-2',
      optedOut: false,
    });
    expect(adminRpc).toHaveBeenCalledWith('get_analytics_identity_for', { p_user: 'user-1' });
  });
  it('passes through opted-out during the deletion grace period', async () => {
    adminRpc.mockResolvedValue({ data: [{ analytics_id: 'a-3', opted_out: true }], error: null });
    expect(await getAnalyticsIdentityFor('user-7')).toEqual({ analyticsId: 'a-3', optedOut: true });
    expect(adminRpc).toHaveBeenCalledWith('get_analytics_identity_for', { p_user: 'user-7' });
  });
  it('returns null when there is no row or on error', async () => {
    adminRpc.mockResolvedValue({ data: [], error: null });
    expect(await getAnalyticsIdentityFor('user-1')).toBeNull();
    adminRpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await getAnalyticsIdentityFor('user-1')).toBeNull();
  });
});
