import { adminRoute, json } from '../../../../lib/google/respond';
import { SITEMAP_URL, sitemaps, submitSitemap } from '../../../../lib/google/search-console';

export const prerender = false;

const list = async () => json(200, { url: SITEMAP_URL, sitemaps: await sitemaps() });

export const GET = adminRoute(list);

export const POST = adminRoute(async () => {
  await submitSitemap();
  return list();
});
