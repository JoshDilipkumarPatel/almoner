// pages (e.g. /blog/[slug]) that aren't in the nav menu. Edit this file,
// never src/app/sitemap.ts (framework-owned). Return one entry per page with an
// app-absolute `path` ('/...'); may be async to fetch data. Return [] if none.
import type { MetadataRoute } from 'next';
import { getAllPosts } from '@/lib/blog/posts';

/** App-absolute `path` (e.g. /blog/my-post) + optional Next sitemap fields. */
export type SeoRoute = { path: string } & Omit<MetadataRoute.Sitemap[number], 'url'>;

export async function seoRoutes(): Promise<SeoRoute[]> {
  return getAllPosts().map((post) => ({
    path: `/blog/${post.slug}`,
    lastModified: new Date(`${post.date}T00:00:00.000Z`),
    priority: 0.7,
  }));
}
