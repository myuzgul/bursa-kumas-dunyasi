import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = 'https://bursakumasdunyasi.com';

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/', '/checkout', '/sepet', '/hesabim', '/auth/', '/siparis-basarili'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
