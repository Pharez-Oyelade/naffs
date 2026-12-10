import type { MetadataRoute } from 'next';
import { getPublishedCmsSlugs } from '@/lib/publicApi';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/leadership`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
  ];

  const publishedPages = await getPublishedCmsSlugs();
  const customRoutes: MetadataRoute.Sitemap = publishedPages
    .filter((p) => !['home', 'about', 'leadership'].includes(p.slug))
    .map((p) => ({
      url: `${baseUrl}/p/${p.slug}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : now,
      changeFrequency: 'weekly',
      priority: 0.6,
    }));

  return [...staticRoutes, ...customRoutes];
}
