import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ analyticsActive: vi.fn() }));
vi.mock('@/lib/analytics/config', () => ({ analyticsActive: m.analyticsActive }));

import { GET, POST } from '../route';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  m.analyticsActive.mockReturnValue(true);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue(
    new Response('{"status":1}', {
      status: 200,
      headers: { 'content-type': 'application/json', 'set-cookie': 'a=1' },
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('/ingest proxy route', () => {
  it('forwards the body without cookies or client IP and returns no set-cookie', async () => {
    const res = await POST(
      new Request('https://www.readiary.net/ingest/e/?ip=0&ver=1', {
        method: 'POST',
        body: 'data=abc',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          cookie: 'sb-x-auth-token=secret',
          authorization: 'Bearer secret',
          'x-forwarded-for': '1.2.3.4',
          'x-real-ip': '1.2.3.4',
          'user-agent': 'UA',
        },
      })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await res.text()).toBe('{"status":1}');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://eu.i.posthog.com/e/?ip=0&ver=1');
    expect(init.method).toBe('POST');
    expect(new TextDecoder().decode(init.body)).toBe('data=abc');
    const sent = new Headers(init.headers);
    expect(sent.get('cookie')).toBeNull();
    expect(sent.get('authorization')).toBeNull();
    expect(sent.get('x-forwarded-for')).toBeNull();
    expect(sent.get('x-real-ip')).toBeNull();
    expect(sent.get('user-agent')).toBe('UA');
    expect(init.redirect).toBe('manual');
  });

  it('GET for static assets goes to the asset host without a body', async () => {
    await GET(new Request('https://www.readiary.net/ingest/static/array.js'));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://eu-assets.i.posthog.com/static/array.js');
    expect(init.body).toBeUndefined();
  });

  it('answers 404 and forwards nothing while analytics is off', async () => {
    m.analyticsActive.mockReturnValue(false);
    const res = await POST(
      new Request('https://www.readiary.net/ingest/e/', { method: 'POST', body: 'x' })
    );
    expect(res.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 502 when PostHog cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('down'));
    const res = await GET(new Request('https://www.readiary.net/ingest/flags/?v=2'));
    expect(res.status).toBe(502);
  });
});
