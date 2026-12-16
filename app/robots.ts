import type { MetadataRoute } from 'next';
import { APP_ROUTE_PREFIXES } from '@/lib/routes';
import { SITE_URL } from '@/lib/site';

/**
 * 로그인 뒤의 화면과 서버 주소는 긁지 않게 한다.
 * /share·/invite·/email은 여기서 막지 않는다 — 막으면 검색 로봇이 그 화면의 noindex를 읽지 못해
 * 다른 곳에 걸린 링크만으로 주소가 검색에 남을 수 있다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [...APP_ROUTE_PREFIXES, '/onboarding', '/api/', '/auth/', '/ingest/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
