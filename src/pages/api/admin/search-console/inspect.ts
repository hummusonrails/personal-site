import { SITE, SITE_HOSTS, pagePath } from '../../../../lib/google/paths';
import { adminRoute, json } from '../../../../lib/google/respond';
import { inspect } from '../../../../lib/google/search-console';

export const prerender = false;

const MAX_URL = 2000;

/** a page of this site from a full address or a path */
function siteUrl(value: string): string | null {
  try {
    const url = new URL(value.trim(), SITE);
    if (!SITE_HOSTS.includes(url.hostname) || !/^https?:$/.test(url.protocol)) return null;
    // the property covers the www host over https
    return `${SITE}${pagePath(url.pathname) === '/' ? '/' : url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export const GET = adminRoute(async ({ url }) => {
  const asked = url.searchParams.get('url') ?? '';
  const target = asked && asked.length <= MAX_URL ? siteUrl(asked) : null;
  if (!target) return json(400, { error: 'Enter the address of a page on this site.' });
  return json(200, await inspect(target));
});
