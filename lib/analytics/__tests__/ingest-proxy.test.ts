import { describe, expect, it } from 'vitest';
import { ingestTarget, forwardRequestHeaders, forwardResponseHeaders } from '../ingest-proxy';

const req = (path: string) => new URL(`https://www.readiary.net${path}`);

describe('ingestTarget', () => {
  it('sends static assets to the EU asset host', () => {
    expect(ingestTarget(req('/ingest/static/array.js?v=1'))).toBe(
      'https://eu-assets.i.posthog.com/static/array.js?v=1'
    );
  });

  it('sends remote config to the EU asset host', () => {
    expect(ingestTarget(req('/ingest/array/phc_x/config.js'))).toBe(
      'https://eu-assets.i.posthog.com/array/phc_x/config.js'
    );
  });

  it('sends everything else to the EU ingestion host keeping the trailing slash and query', () => {
    expect(ingestTarget(req('/ingest/e/?ip=0&ver=1.460.0'))).toBe(
      'https://eu.i.posthog.com/e/?ip=0&ver=1.460.0'
    );
    expect(ingestTarget(req('/ingest/flags/?v=2'))).toBe('https://eu.i.posthog.com/flags/?v=2');
  });

  it('refuses anything outside /ingest/', () => {
    expect(ingestTarget(req('/ingest'))).toBeNull();
    expect(ingestTarget(req('/api/x'))).toBeNull();
  });
});

describe('forwardRequestHeaders', () => {
  it('keeps only content headers and the user agent', () => {
    const out = forwardRequestHeaders(
      new Headers({
        'content-type': 'text/plain',
        'content-encoding': 'gzip',
        'user-agent': 'Mozilla/5.0',
        cookie: 'sb-abc-auth-token=secret-refresh',
        authorization: 'Bearer secret',
        'x-forwarded-for': '1.2.3.4',
        'x-real-ip': '1.2.3.4',
        'x-vercel-forwarded-for': '1.2.3.4',
        'x-vercel-ip-country': 'KR',
        forwarded: 'for=1.2.3.4',
        'cf-connecting-ip': '1.2.3.4',
        referer: 'https://www.readiary.net/entry/8f1c',
        origin: 'https://www.readiary.net',
        host: 'www.readiary.net',
      })
    );
    expect(Object.fromEntries(out.entries())).toEqual({
      'content-type': 'text/plain',
      'content-encoding': 'gzip',
      'user-agent': 'Mozilla/5.0',
    });
  });
});

describe('forwardResponseHeaders', () => {
  it('never passes set-cookie back and drops transfer headers', () => {
    const upstream = new Headers({
      'content-type': 'application/json',
      'cache-control': 'public, max-age=60',
      'content-encoding': 'gzip',
      'content-length': '12',
      'set-cookie': 'ph=1; Domain=.posthog.com',
      'access-control-allow-origin': '*',
    });
    const out = forwardResponseHeaders(upstream);
    expect(out.get('set-cookie')).toBeNull();
    expect(out.get('content-encoding')).toBeNull();
    expect(out.get('content-length')).toBeNull();
    expect(out.get('content-type')).toBe('application/json');
    expect(out.get('cache-control')).toBe('public, max-age=60');
  });
});
