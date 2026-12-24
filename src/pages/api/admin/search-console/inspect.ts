import { pagePath } from '../../../../lib/google/paths';
import { adminRoute, json } from '../../../../lib/google/respond';
import { inspect } from '../../../../lib/google/search-console';
import type { GoogleSite } from '../../../../lib/google/sites';

export const prerender = false;

const MAX_URL = 2000;

/** a page of the site from a full address or a path */
function siteUrl(site: GoogleSite, value: string): string | null {
  try {
    const url = new URL(value.trim(), site.origin);
    if (!site.hosts.includes(url.hostname) || !/^https?:$/.test(url.protocol)) return null;
    // the property covers the site's own host over https
    return `${site.origin}${pagePath(url.pathname) === '/' ? '/' : url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export const GET = adminRoute(async ({ url }, site) => {
  const asked = url.searchParams.get('url') ?? '';
  const target = asked && asked.length <= MAX_URL ? siteUrl(site, asked) : null;
  if (!target) return json(400, { error: `Enter the address of a page on ${site.key}.` });
  return json(200, await inspect(site, target));
});
