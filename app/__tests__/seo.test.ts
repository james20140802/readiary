import { describe, expect, it } from 'vitest';
import robots from '../robots';
import sitemap from '../sitemap';
import { APP_ROUTE_PREFIXES, isAppRoute } from '@/lib/routes';
import { INDEXED_PATHS, SITE_URL, pageMetadata, siteJsonLd, siteVerification } from '@/lib/site';

function disallowed(): string[] {
  const rules = robots().rules;
  const rule = Array.isArray(rules) ? rules[0] : rules;
  return ([] as string[]).concat(rule.disallow ?? []);
}

describe('robots.txt', () => {
  it('keeps crawlers out of every app screen and server path', () => {
    const list = disallowed();
    for (const prefix of APP_ROUTE_PREFIXES) expect(list).toContain(prefix);
    for (const path of ['/onboarding', '/api/', '/auth/', '/ingest/']) expect(list).toContain(path);
  });

  it('leaves noindex pages crawlable so the tag can be read', () => {
    const list = disallowed();
    for (const path of ['/share/e/1', '/invite/a-1', '/email/unsubscribe']) {
      expect(list.some((rule) => path.startsWith(rule))).toBe(false);
    }
  });

  it('points to the sitemap on the canonical host', () => {
    expect(robots().sitemap).toBe('https://www.readiary.net/sitemap.xml');
  });
});

describe('sitemap.xml', () => {
  it('lists only public pages, on the canonical host, none blocked by robots', () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toEqual([
      'https://www.readiary.net',
      'https://www.readiary.net/signup',
      'https://www.readiary.net/terms',
      'https://www.readiary.net/privacy',
      'https://www.readiary.net/copyright',
    ]);
    const list = disallowed();
    for (const path of INDEXED_PATHS) {
      expect(isAppRoute(path)).toBe(false);
      expect(list.some((rule) => path.startsWith(rule))).toBe(false);
    }
  });
});

describe('page metadata', () => {
  it('gives a page its own canonical and preview text', () => {
    const meta = pageMetadata({ title: '제목', description: '설명', path: '/terms' });
    expect(meta.alternates?.canonical).toBe('/terms');
    expect(meta.openGraph).toMatchObject({ title: '제목', description: '설명', url: '/terms' });
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: '제목' });
    expect(SITE_URL).toBe('https://www.readiary.net');
  });

  it('adds site verification only when a value is set', () => {
    expect(siteVerification({})).toBeUndefined();
    expect(siteVerification({ NAVER_SITE_VERIFICATION: ' abc ' })).toEqual({
      other: { 'naver-site-verification': 'abc' },
    });
    expect(siteVerification({ GOOGLE_SITE_VERIFICATION: 'g' })).toEqual({ google: 'g' });
  });
});

describe('structured data', () => {
  it('names the site and its publisher on the canonical host', () => {
    const graph = JSON.parse(siteJsonLd())['@graph'] as Record<string, unknown>[];
    const site = graph.find((node) => node['@type'] === 'WebSite');
    const org = graph.find((node) => node['@type'] === 'Organization');
    expect(site).toMatchObject({ name: 'Readiary', url: `${SITE_URL}/` });
    expect(org).toMatchObject({ name: 'Readiary', url: `${SITE_URL}/` });
    expect(site?.publisher).toEqual({ '@id': org?.['@id'] });
  });

  it('cannot close the script tag it is written into', () => {
    expect(siteJsonLd()).not.toContain('<');
  });
});
