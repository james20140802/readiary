import type { MetadataRoute } from 'next';
import { INDEXED_PATHS, SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXED_PATHS.map((path) => ({
    url: path === '/' ? SITE_URL : `${SITE_URL}${path}`,
    priority: path === '/' ? 1 : 0.5,
  }));
}
