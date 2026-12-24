import { adminRoute, json } from '../../../../lib/google/respond';
import { sitemaps, submitSitemap } from '../../../../lib/google/search-console';
import type { GoogleSite } from '../../../../lib/google/sites';

export const prerender = false;

const list = async (site: GoogleSite) => json(200, { url: site.sitemap, sitemaps: await sitemaps(site) });

export const GET = adminRoute((_, site) => list(site));

export const POST = adminRoute(async (_, site) => {
  if (!site.sitemap) return json(400, { error: `${site.key} has no sitemap` });
  await submitSitemap(site, site.sitemap);
  return list(site);
});
