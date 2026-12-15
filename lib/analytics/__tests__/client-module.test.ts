import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  capture: vi.fn(),
  calls: [] as string[],
}));

vi.mock('@/lib/supabase/client', () => ({ createSupabaseClient: vi.fn() }));
vi.mock('posthog-js', () => ({
  default: {
    init: () => m.calls.push('init'),
    register: () => {},
    capture: (name: string) => {
      m.calls.push(`capture:${name}`);
      m.capture(name);
    },
    identify: () => {},
    reset: () => {},
    opt_in_capturing: () => m.calls.push('opt_in'),
    opt_out_capturing: () => {},
    get_distinct_id: () => 'anon-1',
    _isIdentified: () => false,
    setPersonProperties: () => {},
  },
}));

function stubBrowser() {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    location: {
      href: 'https://www.readiary.net/',
      pathname: '/',
      search: '',
      host: 'www.readiary.net',
    },
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    history: { state: null, replaceState: () => {} },
    matchMedia: () => ({ matches: false }),
  });
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0', maxTouchPoints: 0 });
  vi.stubGlobal('document', { referrer: '' });
}

beforeEach(() => {
  vi.resetModules();
  m.capture.mockReset();
  m.calls.length = 0;
  vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  vi.stubEnv('NEXT_PUBLIC_ANALYTICS_EFFECTIVE_AT', '2020-01-01T00:00:00+09:00');
  stubBrowser();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('module-level track', () => {
  it('holds an on-mount event tracked before the provider starts analytics', async () => {
    const { track, syncAnalyticsLogin } = await import('../client');
    // TrackOnMount의 effect가 AnalyticsProvider의 effect보다 먼저 실행된다
    track({ name: 'landing_viewed' });
    syncAnalyticsLogin(false);
    for (let i = 0; i < 5; i += 1) await settle();
    expect(m.capture).toHaveBeenCalledWith('landing_viewed');
    expect(m.calls.indexOf('capture:landing_viewed')).toBeGreaterThan(m.calls.indexOf('opt_in'));
  });

  it('holds nothing when analytics is off', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');
    const { track, syncAnalyticsLogin } = await import('../client');
    track({ name: 'landing_viewed' });
    syncAnalyticsLogin(false);
    for (let i = 0; i < 5; i += 1) await settle();
    expect(m.calls).toEqual([]);
  });
});
