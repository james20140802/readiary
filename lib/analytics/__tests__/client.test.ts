import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/client', () => ({ createSupabaseClient: vi.fn() }));
import {
  createAnalyticsClient,
  deviceTypeOf,
  displayModeOf,
  kstDay,
  kstMonth,
  scrubCapture,
  scrubExceptionMessage,
  EXCEPTION_MESSAGE_MAX,
  type AnalyticsDeps,
  type PostHogLike,
} from '../client';

type CaptureResult = Parameters<typeof scrubCapture>[0];

function fakePostHog(initial: { distinctId?: string; identified?: boolean } = {}) {
  let distinctId = initial.distinctId ?? 'anon-1';
  let identified = initial.identified ?? false;
  let anonCount = 1;
  const calls: string[] = [];
  const ph = {
    calls,
    init: vi.fn<(key: string, config: Record<string, unknown>) => number>(() => calls.push('init')),
    capture: vi.fn((name: string) => calls.push(`capture:${name}`)),
    identify: vi.fn((id: string) => {
      calls.push(`identify:${id}`);
      distinctId = id;
      identified = true;
    }),
    reset: vi.fn<(resetDeviceId?: boolean) => void>(() => {
      calls.push('reset');
      anonCount += 1;
      distinctId = `anon-${anonCount}`;
      identified = false;
    }),
    opt_in_capturing: vi.fn(() => calls.push('opt_in')),
    opt_out_capturing: vi.fn(() => calls.push('opt_out')),
    get_distinct_id: vi.fn(() => distinctId),
    _isIdentified: vi.fn(() => identified),
    setPersonProperties: vi.fn(() => calls.push('set_person')),
    register: vi.fn<(props: Record<string, unknown>) => void>(() => calls.push('register')),
  };
  return ph satisfies PostHogLike;
}

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const DAY1 = Date.parse('2026-12-22T03:00:00Z'); // 12:00 KST
const DAY2 = Date.parse('2026-12-23T03:00:00Z');

function setup(
  overrides: Partial<AnalyticsDeps> & { url?: string; ph?: ReturnType<typeof fakePostHog> } = {}
) {
  const ph = overrides.ph ?? fakePostHog();
  const storage = fakeStorage();
  const url = new URL(overrides.url ?? 'https://www.readiary.net/today');
  const replaceUrl = vi.fn();
  const deps: AnalyticsDeps = {
    config: { key: 'phc_test' },
    loadPostHog: async () => ph,
    ensureSettings: async () => ({ analyticsId: 'Y', optedOut: false }),
    signupCreatedAt: async () => '2026-11-30T16:00:00Z',
    storage,
    location: { href: url.href, pathname: url.pathname, search: url.search, host: url.host },
    referrer: '',
    replaceUrl,
    gpc: false,
    doNotTrack: false,
    displayMode: 'standalone',
    deviceType: 'mobile',
    now: () => DAY1,
    ...overrides,
  };
  return { ph, storage, replaceUrl, deps, client: createAnalyticsClient(deps) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('logged-in flow', () => {
  it('never loads posthog-js for an opted-out reader (no script, no remote config)', async () => {
    const load = vi.fn(async () => fakePostHog());
    const { client } = setup({
      loadPostHog: load,
      ensureSettings: async () => ({ analyticsId: 'Y', optedOut: true }),
    });
    await client.start(true);
    client.track({ name: 'recall_card_opened' });
    expect(load).not.toHaveBeenCalled();
  });

  it('asks the settings before loading posthog-js', async () => {
    const order: string[] = [];
    const ph = fakePostHog();
    const { client } = setup({
      ensureSettings: async () => {
        order.push('ensure');
        return { analyticsId: 'Y', optedOut: false };
      },
      loadPostHog: async () => {
        order.push('load');
        return ph;
      },
    });
    await client.start(true);
    expect(order).toEqual(['ensure', 'load']);
    expect(ph.init.mock.calls[0][1]).toMatchObject({ opt_out_capturing_by_default: true });
  });

  it('holds events tracked before the settings answer and sends them once after opt-in', async () => {
    let answer!: (v: { analyticsId: string; optedOut: boolean }) => void;
    const { ph, client } = setup({
      ensureSettings: () => new Promise((r) => (answer = r)),
    });
    const started = client.start(true);
    await flush();
    client.track({ name: 'recall_card_opened' });
    expect(ph.capture).not.toHaveBeenCalled();
    answer({ analyticsId: 'Y', optedOut: false });
    await started;
    const sent = ph.capture.mock.calls.filter(([n]) => n === 'recall_card_opened');
    expect(sent).toEqual([['recall_card_opened', {}]]);
    expect(ph.calls.indexOf('capture:recall_card_opened')).toBeGreaterThan(
      ph.calls.indexOf('identify:Y')
    );
  });

  it('never sends held events for an opted-out reader, even after turning analytics back on', async () => {
    let optedOut = true;
    const { ph, client } = setup({
      ensureSettings: async () => ({ analyticsId: 'Y', optedOut }),
    });
    client.track({ name: 'monthly_excerpt_opened', owner: 'mine' });
    await client.start(true);
    optedOut = false;
    await client.setOptOut(false);
    expect(ph.capture).not.toHaveBeenCalledWith('monthly_excerpt_opened', expect.anything());
  });

  it('resets a browser identified as another reader before identifying', async () => {
    const ph = fakePostHog({ distinctId: 'X', identified: true });
    const { client } = setup({ ph });
    await client.start(true);
    expect(ph.calls.indexOf('reset')).toBeGreaterThan(-1);
    expect(ph.calls.indexOf('reset')).toBeLessThan(ph.calls.indexOf('identify:Y'));
    expect(ph.identify).toHaveBeenCalledWith('Y', {}, { signup_month: '2026-12' });
  });

  it('does not reset when the browser is already this reader', async () => {
    const ph = fakePostHog({ distinctId: 'Y', identified: true });
    const { client } = setup({ ph });
    await client.start(true);
    expect(ph.reset).not.toHaveBeenCalled();
  });

  it('opts in before identify so the anonymous visit is linked', async () => {
    const { ph, client } = setup();
    await client.start(true);
    expect(ph.calls.indexOf('opt_in')).toBeLessThan(ph.calls.indexOf('identify:Y'));
    expect(ph.opt_in_capturing).toHaveBeenCalledWith({ captureEventName: false });
  });

  it('sends app_opened once per KST day', async () => {
    const first = setup();
    await first.client.start(true);
    const second = createAnalyticsClient({ ...first.deps });
    await second.start(true);
    const opened = first.ph.capture.mock.calls.filter(([n]) => n === 'app_opened');
    expect(opened).toEqual([['app_opened', { display_mode: 'standalone', device_type: 'mobile' }]]);
    expect(first.storage.map.get('ra:app_opened')).toBe('Y:2026-12-22');

    const nextDay = createAnalyticsClient({ ...first.deps, now: () => DAY2 });
    await nextDay.start(true);
    expect(first.ph.capture.mock.calls.filter(([n]) => n === 'app_opened')).toHaveLength(2);
  });

  it('sends app_opened again when the app comes back on a new KST day without reloading', async () => {
    let now = DAY1;
    const { ph, client } = setup({ now: () => now });
    await client.start(true);
    client.resume();
    expect(ph.capture.mock.calls.filter(([n]) => n === 'app_opened')).toHaveLength(1);
    now = DAY2;
    client.resume();
    client.resume();
    await flush();
    expect(ph.capture.mock.calls.filter(([n]) => n === 'app_opened')).toHaveLength(2);
  });

  it('stops sending when the reader turned analytics off on another device (checked on resume)', async () => {
    let now = DAY1;
    let optedOut = false;
    const { ph, client } = setup({
      now: () => now,
      ensureSettings: async () => ({ analyticsId: 'Y', optedOut }),
    });
    await client.start(true);
    optedOut = true;
    now = DAY2;
    client.resume();
    client.track({ name: 'book_finished', has_total_pages: true });
    await flush();
    client.track({ name: 'recall_card_opened' });
    const names = ph.capture.mock.calls.map(([n]) => n);
    expect(names.filter((n) => n === 'app_opened')).toHaveLength(1);
    expect(names).not.toContain('book_finished');
    expect(names).not.toContain('recall_card_opened');
    expect(ph.opt_out_capturing).toHaveBeenCalled();
  });

  it('retries on a later resume after a failed recheck, and stays off until it succeeds', async () => {
    let now = DAY1;
    const results = [
      { analyticsId: 'Y', optedOut: false },
      null,
      { analyticsId: 'Y', optedOut: false },
    ];
    const ensureSettings = vi.fn(async () => results.shift() ?? null);
    const { ph, client } = setup({ now: () => now, ensureSettings });
    await client.start(true);
    now = DAY1 + 6 * 60_000;
    client.resume();
    await flush();
    client.track({ name: 'recall_card_opened' });
    expect(ph.capture).not.toHaveBeenCalledWith('recall_card_opened', expect.anything());

    now = DAY1 + 8 * 60_000; // 실패 직후 5분 안에는 다시 묻지 않는다
    client.resume();
    await flush();
    expect(ensureSettings).toHaveBeenCalledTimes(2);

    now = DAY1 + 12 * 60_000;
    client.resume();
    await flush();
    expect(ensureSettings).toHaveBeenCalledTimes(3);
    client.track({ name: 'recall_card_opened' });
    expect(ph.capture).toHaveBeenCalledWith('recall_card_opened', {});
  });

  it('rechecks the setting at most once per 5 minutes of resumes', async () => {
    let now = DAY1;
    const ensureSettings = vi.fn(async () => ({ analyticsId: 'Y', optedOut: false }));
    const { client } = setup({ now: () => now, ensureSettings });
    await client.start(true);
    now = DAY1 + 4 * 60_000;
    client.resume();
    await flush();
    expect(ensureSettings).toHaveBeenCalledTimes(1);
    now = DAY1 + 6 * 60_000;
    client.resume();
    await flush();
    expect(ensureSettings).toHaveBeenCalledTimes(2);
  });

  it('resume sends nothing for an anonymous visitor, an opted-out reader, or after logout', async () => {
    const anon = setup({ now: () => DAY2 });
    await anon.client.start(false);
    anon.client.resume();
    expect(anon.ph.capture.mock.calls.filter(([n]) => n === 'app_opened')).toHaveLength(0);

    const off = setup({ ensureSettings: async () => ({ analyticsId: 'Y', optedOut: true }) });
    await off.client.start(true);
    off.client.resume();
    await flush();
    expect(off.ph.capture).not.toHaveBeenCalled();

    let now = DAY1;
    const out = setup({ now: () => now });
    await out.client.start(true);
    out.client.reset();
    now = DAY2;
    out.client.resume();
    await flush();
    expect(out.ph.capture.mock.calls.filter(([n]) => n === 'app_opened')).toHaveLength(1);
  });

  it('logout then another account: reset clears the day key and the next identify is clean', async () => {
    const { ph, storage, deps, client } = setup();
    await client.start(true);
    client.reset();
    expect(ph.reset).toHaveBeenCalledTimes(1);
    expect(storage.map.has('ra:app_opened')).toBe(false);
    client.track({ name: 'recall_card_opened' });
    expect(ph.capture).not.toHaveBeenCalledWith('recall_card_opened', expect.anything());

    const other = createAnalyticsClient({
      ...deps,
      ensureSettings: async () => ({ analyticsId: 'Z', optedOut: false }),
    });
    await other.start(true);
    expect(ph.reset).toHaveBeenCalledTimes(1);
    expect(ph.identify).toHaveBeenLastCalledWith('Z', {}, { signup_month: '2026-12' });
    expect(storage.map.get('ra:app_opened')).toBe('Z:2026-12-22');
  });

  it('does nothing further when the settings call fails', async () => {
    const { ph, client } = setup({ ensureSettings: async () => null });
    await client.start(true);
    client.track({ name: 'recall_card_opened' });
    expect(ph.identify).not.toHaveBeenCalled();
    expect(ph.capture).not.toHaveBeenCalled();
  });

  it('tracks allowed events once ready', async () => {
    const { ph, client } = setup();
    await client.start(true);
    client.track({ name: 'monthly_excerpt_opened', owner: 'mine' });
    expect(ph.capture).toHaveBeenCalledWith('monthly_excerpt_opened', { owner: 'mine' });
  });
});

describe('opt-out switch', () => {
  it('stops capturing at once and resumes after turning back on', async () => {
    let optedOut = false;
    const { ph, client } = setup({ ensureSettings: async () => ({ analyticsId: 'Y', optedOut }) });
    await client.start(true);
    optedOut = true;
    client.setOptOut(true);
    expect(ph.opt_out_capturing).toHaveBeenCalledTimes(1);
    client.track({ name: 'recall_card_opened' });
    expect(ph.capture).not.toHaveBeenCalledWith('recall_card_opened', expect.anything());

    optedOut = false;
    await client.setOptOut(false);
    client.track({ name: 'recall_card_opened' });
    expect(ph.capture).toHaveBeenCalledWith('recall_card_opened', {});
    expect(ph.capture.mock.calls.filter(([n]) => n === 'app_opened')).toHaveLength(1);
  });

  it('turning off while posthog-js is still loading stops the flow before opt-in', async () => {
    let loaded!: (ph: PostHogLike) => void;
    const ph = fakePostHog();
    const { client } = setup({ loadPostHog: () => new Promise((r) => (loaded = r)) });
    const started = client.start(true);
    await flush();
    await client.setOptOut(true);
    client.track({ name: 'recall_card_opened' });
    loaded(ph);
    await started;
    await flush();
    expect(ph.opt_in_capturing).not.toHaveBeenCalled();
    expect(ph.identify).not.toHaveBeenCalled();
    expect(ph.capture).not.toHaveBeenCalled();
  });

  it('turning back on loads posthog-js for a reader who never loaded it', async () => {
    let optedOut = true;
    const load = vi.fn(async () => fakePostHog());
    const { client } = setup({
      loadPostHog: load,
      ensureSettings: async () => ({ analyticsId: 'Y', optedOut }),
    });
    await client.start(true);
    expect(load).not.toHaveBeenCalled();
    optedOut = false;
    await client.setOptOut(false);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('is a no-op before initialization', async () => {
    const { ph, client } = setup();
    await client.setOptOut(true);
    await client.setOptOut(false);
    expect(ph.opt_out_capturing).not.toHaveBeenCalled();
    expect(ph.init).not.toHaveBeenCalled();
  });
});

describe('anonymous flow', () => {
  it('opts in and records first-touch properties once', async () => {
    const { ph, client } = setup({
      url: 'https://www.readiary.net/invite/someone?utm_source=insta&utm_medium=bio&x=1',
      referrer: 'https://l.instagram.com/abc?u=1',
    });
    await client.start(false);
    expect(ph.opt_in_capturing).toHaveBeenCalledWith({ captureEventName: false });
    expect(ph.setPersonProperties).toHaveBeenCalledWith(undefined, {
      utm_source: 'insta',
      utm_medium: 'bio',
      first_referrer_domain: 'l.instagram.com',
      first_screen: '/invite/[user]',
      entry_via: 'invite',
    });
    expect(ph.identify).not.toHaveBeenCalled();
  });

  it('sends first-touch properties only once per anonymous visitor', async () => {
    const { ph, deps, client } = setup();
    await client.start(false);
    await createAnalyticsClient({ ...deps }).start(false);
    expect(ph.setPersonProperties).toHaveBeenCalledTimes(1);
  });

  it('marks a visit that came from a notification as entry_via notification', async () => {
    const url = new URL('https://www.readiary.net/notifications/inbox?from=push');
    const location = { href: url.href, pathname: url.pathname, search: url.search, host: url.host };
    const { ph, client } = setup({
      location,
      // 실제 history.replaceState처럼 window.location이 바로 바뀐다
      replaceUrl: (next) => {
        const u = new URL(next, url.origin);
        Object.assign(location, { href: u.href, pathname: u.pathname, search: u.search });
      },
    });
    await client.start(false);
    expect(location.search).toBe('');
    expect(ph.setPersonProperties).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ entry_via: 'notification', first_screen: '/notifications/inbox' })
    );
  });

  it('resets a browser still identified from a past login', async () => {
    const ph = fakePostHog({ distinctId: 'X', identified: true });
    const { client } = setup({ ph });
    await client.start(false);
    expect(ph.calls.indexOf('reset')).toBeLessThan(ph.calls.indexOf('opt_in'));
  });
});

describe('notification entry', () => {
  it('?from=push sends notification_opened once without kind and strips only from', async () => {
    const { ph, replaceUrl, client } = setup({
      url: 'https://www.readiary.net/notifications/inbox?from=push&tab=all#top',
    });
    await client.start(true);
    const sent = ph.capture.mock.calls.filter(([n]) => n === 'notification_opened');
    expect(sent).toEqual([['notification_opened', { channel: 'push' }]]);
    expect(replaceUrl).toHaveBeenCalledWith('/notifications/inbox?tab=all#top');
  });

  it('?from=email&kind=news keeps kind and strips both', async () => {
    const { ph, replaceUrl, client } = setup({
      url: 'https://www.readiary.net/today?from=email&kind=news',
    });
    await client.start(false);
    expect(ph.capture).toHaveBeenCalledWith('notification_opened', {
      channel: 'email',
      kind: 'news',
    });
    expect(replaceUrl).toHaveBeenCalledWith('/today');
  });

  it('?from=email&kind=evil drops the unknown kind and leaves it in the address', async () => {
    const { ph, replaceUrl, client } = setup({
      url: 'https://www.readiary.net/today?from=email&kind=evil',
    });
    await client.start(false);
    expect(ph.capture).toHaveBeenCalledWith('notification_opened', { channel: 'email' });
    expect(replaceUrl).toHaveBeenCalledWith('/today?kind=evil');
  });

  it('strips the marker but sends nothing for an opted-out reader', async () => {
    const { ph, replaceUrl, client } = setup({
      url: 'https://www.readiary.net/notifications/inbox?from=push',
      ensureSettings: async () => ({ analyticsId: 'Y', optedOut: true }),
    });
    await client.start(true);
    expect(replaceUrl).toHaveBeenCalledWith('/notifications/inbox');
    expect(ph.capture).not.toHaveBeenCalled();
  });

  it('leaves unrelated addresses alone', async () => {
    const { replaceUrl, client } = setup({ url: 'https://www.readiary.net/today?from=friend' });
    await client.start(true);
    expect(replaceUrl).not.toHaveBeenCalled();
  });
});

describe('gates', () => {
  it('does not init with Global Privacy Control', async () => {
    const { ph, replaceUrl, client } = setup({
      gpc: true,
      url: 'https://www.readiary.net/x?from=push',
    });
    await client.start(true);
    expect(ph.init).not.toHaveBeenCalled();
    expect(replaceUrl).not.toHaveBeenCalled();
  });

  it('does not load posthog at all with Do Not Track', async () => {
    const load = vi.fn();
    const { replaceUrl, client } = setup({
      doNotTrack: true,
      loadPostHog: load,
      url: 'https://www.readiary.net/x?from=push',
    });
    await client.start(true);
    await client.start(false);
    expect(load).not.toHaveBeenCalled();
    expect(replaceUrl).not.toHaveBeenCalled();
  });

  it('does nothing without config', async () => {
    const load = vi.fn();
    const { client } = setup({ config: null, loadPostHog: load });
    await client.start(true);
    expect(load).not.toHaveBeenCalled();
  });

  it('track before start is held and sent once after opt-in (TrackOnMount runs before the provider)', async () => {
    const { ph, client } = setup();
    client.track({ name: 'landing_viewed' });
    await client.start(false);
    await client.sync(false);
    expect(ph.capture.mock.calls.filter(([n]) => n === 'landing_viewed')).toEqual([
      ['landing_viewed', {}],
    ]);
  });

  it('drops held events when the login state changes before they are sent', async () => {
    let loaded!: (ph: PostHogLike) => void;
    const ph = fakePostHog();
    const { client } = setup({ loadPostHog: () => new Promise((r) => (loaded = r)) });
    const anon = client.sync(false);
    client.track({ name: 'landing_viewed' });
    const login = client.sync(true, 'user-1');
    loaded(ph);
    await anon;
    await login;
    expect(ph.capture).not.toHaveBeenCalledWith('landing_viewed', expect.anything());
  });

  it('holds at most 10 events', async () => {
    const { ph, client } = setup();
    for (let i = 0; i < 12; i += 1) client.track({ name: 'recall_card_opened' });
    await client.start(false);
    expect(ph.capture.mock.calls.filter(([n]) => n === 'recall_card_opened')).toHaveLength(10);
  });

  it('holds nothing after reset or while analytics is off', async () => {
    const off = setup({ gpc: true });
    off.client.track({ name: 'landing_viewed' });
    await off.client.start(false);
    expect(off.ph.capture).not.toHaveBeenCalled();

    const { ph, client } = setup();
    client.track({ name: 'landing_viewed' });
    client.reset();
    await client.start(false);
    expect(ph.capture).not.toHaveBeenCalledWith('landing_viewed', expect.anything());
  });

  it('inits once with the agreed options', async () => {
    const { ph, client } = setup();
    await client.start(false);
    await client.start(true);
    expect(ph.init).toHaveBeenCalledTimes(1);
    const [key, options] = ph.init.mock.calls[0];
    expect(key).toBe('phc_test');
    expect(options).toMatchObject({
      api_host: '/ingest',
      ui_host: 'https://eu.posthog.com',
      persistence: 'localStorage',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      respect_dnt: true,
      opt_out_capturing_by_default: true,
      enable_heatmaps: false,
      capture_heatmaps: false,
      capture_performance: false,
      capture_exceptions: false,
      capture_dead_clicks: false,
      disable_conversations: true,
      disable_product_tours: true,
      disable_web_experiments: true,
    });
    expect(typeof options.before_send).toBe('function');
  });

  it('turns on exception autocapture only from the error-tracking effective time (2027-01-28 KST)', async () => {
    const before = setup({ now: () => Date.parse('2027-01-27T23:59:59+09:00') });
    await before.client.start(false);
    expect(before.ph.init.mock.calls[0][1]).toMatchObject({ capture_exceptions: false });

    const after = setup({ now: () => Date.parse('2027-01-28T00:00:00+09:00') });
    await after.client.start(false);
    expect(after.ph.init.mock.calls[0][1]).toMatchObject({
      capture_exceptions: {
        capture_unhandled_errors: true,
        capture_unhandled_rejections: true,
        capture_console_errors: false,
      },
    });
  });

  it('before_send drops $exception before the effective time even if posthog-js produced one', async () => {
    let now = Date.parse('2027-01-27T23:59:00+09:00');
    const { ph, client } = setup({ now: () => now });
    await client.start(false);
    const beforeSend = ph.init.mock.calls[0][1].before_send as (cr: CaptureResult) => unknown;
    const cr: CaptureResult = {
      uuid: 'u',
      event: '$exception',
      properties: { $exception_list: [{ type: 'TypeError', value: 'x' }] },
    };
    expect(beforeSend(cr)).toBeNull();
    now = Date.parse('2027-01-28T00:00:00+09:00');
    expect(beforeSend(cr)).not.toBeNull();
  });

  it('before_send drops $exception while capture is suspended (failed settings lookup after anonymous start, opt-out, reset)', async () => {
    const exception: CaptureResult = {
      uuid: 'u',
      event: '$exception',
      properties: { $exception_list: [{ type: 'TypeError', value: 'x' }] },
    };
    const now = () => Date.parse('2027-01-28T09:00:00+09:00');

    const failed = setup({ now, ensureSettings: async () => null });
    await failed.client.start(false);
    const failedSend = failed.ph.init.mock.calls[0][1].before_send as (
      cr: CaptureResult
    ) => unknown;
    expect(failedSend(exception)).not.toBeNull();
    await failed.client.sync(true, 'user-1');
    expect(failedSend(exception)).toBeNull();

    const optedOut = setup({ now });
    await optedOut.client.start(true);
    const optedOutSend = optedOut.ph.init.mock.calls[0][1].before_send as (
      cr: CaptureResult
    ) => unknown;
    expect(optedOutSend(exception)).not.toBeNull();
    await optedOut.client.setOptOut(true);
    expect(optedOutSend(exception)).toBeNull();

    const reset = setup({ now });
    await reset.client.start(false);
    const resetSend = reset.ph.init.mock.calls[0][1].before_send as (cr: CaptureResult) => unknown;
    reset.client.reset();
    expect(resetSend(exception)).toBeNull();
  });

  it('turns off GeoIP for every event right after init', async () => {
    const { ph, client } = setup();
    await client.start(false);
    expect(ph.register).toHaveBeenCalledWith({ $geoip_disable: true });
    expect(ph.calls.indexOf('register')).toBe(ph.calls.indexOf('init') + 1);
  });
});

describe('scrubCapture (before_send)', () => {
  const base = (over: Partial<CaptureResult>): CaptureResult => ({
    uuid: 'u',
    event: 'recall_card_opened',
    properties: {},
    ...over,
  });

  it('rewrites addresses to screen names and removes the IP', () => {
    const out = scrubCapture(
      base({
        properties: {
          $current_url: 'https://www.readiary.net/entry/8f1c?q=x',
          $pathname: '/entry/8f1c',
          $referrer: 'https://www.instagram.com/p/abc',
          $ip: '1.2.3.4',
          $session_entry_url: 'https://www.readiary.net/u/somebody?utm_source=a',
          $session_entry_pathname: '/u/somebody',
          $session_entry_referrer: '$direct',
          title: '내 책',
          gclid: 'click',
          $fbc: 'fb.1.123.click',
          $fbp: 'fb.1.123.456',
        },
        $set: { $fbc: 'fb.1.123.click', $fbp: 'fb.1.123.456' },
        $set_once: {
          $initial_current_url: 'https://www.readiary.net/books/42',
          $initial_referrer: 'https://www.readiary.net/today',
          $initial_pathname: '/books/42',
        },
      }),
      'www.readiary.net'
    );
    expect(out?.properties).toEqual({
      $current_url: 'https://www.readiary.net/entry/[id]',
      $pathname: '/entry/[id]',
      $referrer: 'www.instagram.com',
      $session_entry_url: 'https://www.readiary.net/other?utm_source=a',
      $session_entry_pathname: 'other',
      $session_entry_referrer: '$direct',
      $geoip_disable: true,
    });
    expect(out?.$set).toEqual({});
    expect(out?.$set_once).toEqual({
      $initial_current_url: 'https://www.readiary.net/books/[id]',
      $initial_referrer: '$direct',
      $initial_pathname: '/books/[id]',
    });
  });

  it('keeps only utm_source/medium/campaign from session-entry and initial campaign params', () => {
    const out = scrubCapture(
      base({
        properties: {
          $session_entry_utm_source: 'insta',
          $session_entry_utm_medium: 'bio',
          $session_entry_utm_campaign: 'launch',
          $session_entry_utm_term: 'term',
          $session_entry_utm_content: 'content',
          $session_entry_gclid: 'g',
          $session_entry_fbclid: 'f',
          $session_entry_oppref: 'o',
          $session_entry_ph_keyword: '책 일기',
          $session_entry_search_engine: 'google',
          $search_engine: 'google',
          ph_keyword: '책 일기',
        },
        $set_once: {
          $initial_utm_source: 'insta',
          $initial_utm_term: 'term',
          $initial_gclid: 'g',
          $initial_ph_keyword: '책 일기',
          $initial_search_engine: 'google',
          initial_gclid: 'g',
        },
      }),
      'www.readiary.net'
    );
    expect(out?.properties).toEqual({
      $session_entry_utm_source: 'insta',
      $session_entry_utm_medium: 'bio',
      $session_entry_utm_campaign: 'launch',
      $geoip_disable: true,
    });
    expect(out?.$set_once).toEqual({ $initial_utm_source: 'insta' });
  });

  it('drops device details beyond device, OS and browser kind', () => {
    const out = scrubCapture(
      base({
        properties: {
          $os: 'iOS',
          $os_version: '17.0',
          $browser: 'Mobile Safari',
          $browser_version: 17,
          $device: 'iPhone',
          $device_type: 'Mobile',
          $device_id: 'dev-1',
          $lib: 'web',
          $lib_version: '1.460.0',
          $raw_user_agent: 'Mozilla/5.0 (iPhone)',
          $screen_height: 844,
          $screen_width: 390,
          $viewport_height: 700,
          $viewport_width: 390,
          $timezone: 'Asia/Seoul',
          $timezone_offset: -540,
          $browser_language: 'ko-KR',
          $browser_language_prefix: 'ko',
          $geoip_disable: true,
        },
        $set_once: { $initial_browser_language: 'ko-KR', $initial_timezone: 'Asia/Seoul' },
      }),
      'www.readiary.net'
    );
    expect(out?.properties).toEqual({
      $os: 'iOS',
      $os_version: '17.0',
      $browser: 'Mobile Safari',
      $browser_version: 17,
      $device: 'iPhone',
      $device_type: 'Mobile',
      $device_id: 'dev-1',
      $lib: 'web',
      $lib_version: '1.460.0',
      $geoip_disable: true,
    });
    expect(out?.$set_once).toEqual({});
  });

  it('marks every event as no-GeoIP even after reset(true) cleared the super property', () => {
    const out = scrubCapture(base({ properties: { $lib: 'web' } }), 'www.readiary.net');
    expect(out?.properties.$geoip_disable).toBe(true);
  });

  it('drops events outside the allow list', () => {
    expect(scrubCapture(base({ event: '$pageview' }), 'h')).toBeNull();
    expect(scrubCapture(base({ event: '$opt_in' }), 'h')).toBeNull();
    expect(scrubCapture(base({ event: 'entry_saved' }), 'h')).toBeNull();
    expect(scrubCapture(base({ event: '$identify' }), 'h')).not.toBeNull();
    expect(scrubCapture(base({ event: '$set' }), 'h')).not.toBeNull();
  });
});

describe('scrubCapture — $exception (오류 기록)', () => {
  const exception = (properties: Record<string, unknown>): CaptureResult => ({
    uuid: 'u',
    event: '$exception',
    properties,
  });

  it('is dropped unless exceptions are allowed', () => {
    expect(scrubCapture(exception({ $exception_list: [] }), 'h')).toBeNull();
    expect(scrubCapture(exception({ $exception_list: [] }), 'h', true)).not.toBeNull();
  });

  it('keeps type, scrubbed message, mechanism and code location only', () => {
    const out = scrubCapture(
      exception({
        $exception_list: [
          {
            type: 'SyntaxError',
            value:
              'Unexpected token \'오\', "오늘 밑줄 친 문장" is not valid JSON at https://www.readiary.net/books/abc?x=1 for me@example.com',
            mechanism: { type: 'onerror', handled: false, synthetic: false, extra: { a: 1 } },
            stacktrace: {
              type: 'raw',
              frames: [
                {
                  platform: 'web:javascript',
                  filename: 'https://www.readiary.net/_next/static/chunks/app/page-1.js?v=2',
                  function: 'onSave',
                  lineno: 1,
                  colno: 2345,
                  in_app: true,
                  context_line: 'const quote = "비밀";',
                  vars: { quote: '비밀' },
                },
                {
                  platform: 'web:javascript',
                  filename: 'https://www.readiary.net/u/nick%23123',
                  function: '?',
                  lineno: 3,
                  colno: 4,
                  in_app: true,
                },
              ],
            },
          },
        ],
        $exception_level: 'error',
        $exception_steps: [{ $message: '문장 저장 버튼', $timestamp: 't' }],
        $exception_personURL: 'https://eu.posthog.com/person/x',
        $current_url: 'https://www.readiary.net/books/abc-123?utm_source=x&q=secret',
        $browser: 'Safari',
        $ip: '1.2.3.4',
      }),
      'www.readiary.net',
      true
    )!;
    const props = out.properties;
    expect(props.$exception_steps).toBeUndefined();
    expect(props.$exception_personURL).toBeUndefined();
    expect(props.$ip).toBeUndefined();
    expect(props.$exception_level).toBe('error');
    expect(props.$current_url).toBe('https://www.readiary.net/books/[id]?utm_source=x');
    expect(props.$browser).toBe('Safari');
    expect(props.$geoip_disable).toBe(true);
    const [entry] = props.$exception_list as Record<string, unknown>[];
    expect(entry.type).toBe('SyntaxError');
    expect(entry.value).toBe('Unexpected token \'…\', "…" is not valid JSON at [url] for [email]');
    expect(entry.mechanism).toEqual({ type: 'onerror', handled: false, synthetic: false });
    const frames = (entry.stacktrace as { frames: Record<string, unknown>[] }).frames;
    expect(frames[0]).toEqual({
      platform: 'web:javascript',
      filename: 'https://www.readiary.net/_next/static/chunks/app/page-1.js',
      function: 'onSave',
      lineno: 1,
      colno: 2345,
      in_app: true,
    });
    expect(frames[1].filename).toBe('https://www.readiary.net/other');
    expect(JSON.stringify(out)).not.toContain('비밀');
    expect(JSON.stringify(out)).not.toContain('밑줄');
    expect(JSON.stringify(out)).not.toContain('nick');
  });

  it('removes single-quoted text of any length but keeps English contractions', () => {
    expect(scrubExceptionMessage("Validation failed for '비공개 메모'")).toBe(
      "Validation failed for '…'"
    );
    expect(scrubExceptionMessage("Unknown key 'a'")).toBe("Unknown key '…'");
    expect(scrubExceptionMessage("Can't find 'x'")).toBe("Can't find '…'");
    expect(scrubExceptionMessage("Cannot read properties of undefined (reading 'nick')")).toBe(
      "Cannot read properties of undefined (reading '…')"
    );
    expect(scrubExceptionMessage("Book 'Kim's diary' isn't saved")).toBe("Book '…' isn't saved");
    expect(scrubExceptionMessage("It's fine")).toBe("It's fine");
  });

  it('removes JSON parse excerpts even when the input has its own double quotes', () => {
    const parseError = (input: string) => {
      try {
        JSON.parse(input);
      } catch (error) {
        return (error as Error).message;
      }
      throw new Error('parsed');
    };
    const embedded = scrubExceptionMessage(parseError('a "비밀" b'))!;
    expect(embedded).not.toContain('비밀');
    expect(embedded).toMatch(/^Unexpected token '…', "…" is not valid JSON$/);
    const singleInside = scrubExceptionMessage(parseError(`x '메모' "주소" y`))!;
    expect(singleInside).not.toMatch(/메모|주소/);
  });

  it('drops everything after a lone quote', () => {
    expect(scrubExceptionMessage('Unexpected "비밀 메모')).toBe('Unexpected "…');
    expect(scrubExceptionMessage("failed for '철수 메모")).toBe("failed for '…");
  });

  it('cuts the message to 300 characters', () => {
    expect(scrubExceptionMessage('a'.repeat(500))).toHaveLength(EXCEPTION_MESSAGE_MAX);
    expect(EXCEPTION_MESSAGE_MAX).toBe(300);
  });
});

describe('derived values', () => {
  it('kstDay and kstMonth use Korean time', () => {
    expect(kstDay(Date.parse('2026-12-21T15:30:00Z'))).toBe('2026-12-22');
    expect(kstMonth('2026-11-30T16:00:00Z')).toBe('2026-12');
    expect(kstMonth('nope')).toBeNull();
  });

  it('displayModeOf', () => {
    expect(displayModeOf({ standaloneMedia: true })).toBe('standalone');
    expect(displayModeOf({ standaloneMedia: false, iosStandalone: true })).toBe('standalone');
    expect(displayModeOf({ standaloneMedia: false })).toBe('browser');
  });

  it('deviceTypeOf', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148';
    const ipad = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Mobile/15E148';
    const ipadDesktop = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15';
    const androidPhone = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36';
    const androidTab = 'Mozilla/5.0 (Linux; Android 14; SM-X710) Safari/537.36';
    const win = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36';
    expect(deviceTypeOf(iphone, 5)).toBe('mobile');
    expect(deviceTypeOf(ipad, 5)).toBe('tablet');
    expect(deviceTypeOf(ipadDesktop, 5)).toBe('tablet');
    expect(deviceTypeOf(ipadDesktop, 0)).toBe('desktop');
    expect(deviceTypeOf(androidPhone, 5)).toBe('mobile');
    expect(deviceTypeOf(androidTab, 5)).toBe('tablet');
    expect(deviceTypeOf(win, 0)).toBe('desktop');
  });
});

describe('fix round 1', () => {
  it('client-side login: stops capturing at once and identifies only after ensure', async () => {
    let answer!: (v: { analyticsId: string; optedOut: boolean }) => void;
    const { ph, client } = setup({
      ensureSettings: () => new Promise((r) => (answer = r)),
    });
    await client.sync(false);
    client.track({ name: 'landing_viewed' });
    expect(ph.capture).toHaveBeenCalledWith('landing_viewed', {});

    const login = client.sync(true, 'user-1');
    client.track({ name: 'recall_card_opened' });
    await flush();
    client.track({ name: 'recall_card_opened' });
    expect(ph.capture).not.toHaveBeenCalledWith('recall_card_opened', expect.anything());
    expect(ph.identify).not.toHaveBeenCalled();

    answer({ analyticsId: 'Y', optedOut: false });
    await login;
    expect(ph.identify).toHaveBeenCalledWith('Y', {}, { signup_month: '2026-12' });
    client.track({ name: 'recall_card_opened' });
    expect(ph.capture).toHaveBeenCalledWith('recall_card_opened', {});
  });

  it('dedupes the same state from prop and INITIAL_SESSION, restarts on account change', async () => {
    const ensure = vi.fn(async () => ({ analyticsId: 'Y', optedOut: false }));
    const { client } = setup({ ensureSettings: ensure });
    await client.sync(true);
    await client.sync(true, 'user-1');
    await client.sync(true, 'user-1');
    expect(ensure).toHaveBeenCalledTimes(1);
    await client.sync(true, 'user-2');
    expect(ensure).toHaveBeenCalledTimes(2);
    await client.sync(false);
    await client.sync(false);
    expect(ensure).toHaveBeenCalledTimes(2);
  });

  it('reset never throws into logout paths', async () => {
    const { ph, storage, client } = setup();
    await client.start(true);
    ph.reset.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => client.reset()).not.toThrow();
    expect(storage.map.has('ra:app_opened')).toBe(false);
  });

  it('reset also resets the device id', async () => {
    const ph = fakePostHog({ distinctId: 'X', identified: true });
    const { client } = setup({ ph });
    await client.start(true);
    client.reset();
    expect(ph.reset.mock.calls.every(([deviceId]) => deviceId === true)).toBe(true);
    expect(ph.reset).toHaveBeenCalledTimes(2);
  });

  it('skips init when localStorage is missing or unusable (posthog would fall back to cookies)', async () => {
    const missing = setup({ storage: null });
    await missing.client.start(false);
    expect(missing.ph.init).not.toHaveBeenCalled();

    const throwing = setup({
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceeded');
        },
        removeItem: () => {},
      },
    });
    await throwing.client.start(true);
    expect(throwing.ph.init).not.toHaveBeenCalled();
  });
});
