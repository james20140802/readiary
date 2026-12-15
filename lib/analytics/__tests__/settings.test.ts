import { beforeEach, describe, expect, it, vi } from 'vitest';

const adminRpc = vi.fn();
vi.mock('@/lib/account/admin', () => ({ accountAdmin: () => ({ rpc: adminRpc }) }));
import { getAnalyticsIdentityFor } from '../settings';

beforeEach(() => adminRpc.mockReset());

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
