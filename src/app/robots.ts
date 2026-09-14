import { SITE_URL } from '@/lib/utils';
import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin/', '/api/', '/profile/', '/cart/', '/checkout/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
