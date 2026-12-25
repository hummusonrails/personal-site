import { SITE_METADATA } from '@/consts';

// One production origin for every absolute URL the site emits. The live site
// answers on www and redirects the bare host there.
export const SITE_ORIGIN = new URL(SITE_METADATA.siteUrl).origin;
const SITE_HOST = new URL(SITE_ORIGIN).hostname;
const BARE_HOST = SITE_HOST.replace(/^www\./, '');
// A scheme ("https:") or protocol-relative ("//host") prefix means the value names a host.
const HAS_HOST = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

/** Absolute production URL for a request pathname. Never reads a host from the path. */
export function pathUrl(pathname: string): string {
  // Collapse leading slashes so //evil.example/x stays on this host.
  return new URL(`${SITE_ORIGIN}/${pathname.replace(/^[\\/]+/, '')}`).toString();
}

/**
 * Absolute production URL for a page. Page URLs have no trailing slash, the
 * form the site's own links, the sitemap and the feed use, so /blog and
 * /blog/ name the same page. Only the home page is a bare slash.
 */
export function pageUrl(pathname: string): string {
  const url = new URL(pathUrl(pathname));
  url.pathname = url.pathname.replace(/(?<=.)\/+$/, '');
  return url.toString();
}

/** A configured URL or path: this site's own host moves to production www, any other host is returned verbatim. */
function resolveConfigured(value: string): string {
  if (!HAS_HOST.test(value)) return pathUrl(value);
  let url: URL;
  try {
    url = new URL(value, `${SITE_ORIGIN}/`);
  } catch {
    return value;
  }
  if (url.hostname !== SITE_HOST && url.hostname !== BARE_HOST) return value;
  // Start from the production origin and copy only the path, query and fragment, so a stray
  // scheme, port or credential never reaches the output and a path like //host stays on this host.
  const out = new URL(SITE_ORIGIN);
  out.pathname = url.pathname;
  out.search = url.search;
  out.hash = url.hash;
  return out.toString();
}

// Where Ben publishes copies of posts whose original is on this site.
const COPY_SITES: Record<string, string> = { 'x.com': 'X', 'twitter.com': 'X', 'dev.to': 'dev.to' };
const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');

/** True when an address is one of Ben's copies rather than another publication's original. */
export function isOwnCopy(url: string): boolean {
  return host(url) in COPY_SITES;
}

/** The name readers know a copy's site by. */
export function siteName(url: string): string {
  return COPY_SITES[host(url)] ?? host(url);
}

/** Canonical for a page: another publication's original wins unchanged. */
export function canonicalFor(pathname: string, override?: string): string {
  return override ? resolveConfigured(override) : pageUrl(pathname);
}

export function pageMeta({ pathname, canonicalUrl, image = SITE_METADATA.socialBanner }: {
  pathname: string;
  canonicalUrl?: string;
  image?: string;
}) {
  return {
    canonical: canonicalFor(pathname, canonicalUrl),
    // Social cards point at this page on the production host, never at the
    // request host, its query string or an external canonical.
    url: pageUrl(pathname),
    image: resolveConfigured(image),
  };
}
