import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/config/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: ['/', '/api/v1/feeds/'], disallow: ['/api/', '/admin', '/minii', '/zar-oruulah', '/nevtreh', '/vip/', '/tolbor/', '/messenger', '/haritsuulah', '/hadgalsan'] },
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
