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
 * Absolute production URL for a page. Page URLs end in a slash, the form the
 * sitemap and the feed list, so /blog and /blog/ name the same page. Paths
 * whose last segment has an extension (/index.md, /rss.xml) are left alone.
 */
export function pageUrl(pathname: string): string {
  const url = new URL(pathUrl(pathname));
  if (!url.pathname.endsWith('/') && !/\.[a-z\d]+$/i.test(url.pathname)) url.pathname += '/';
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

/** Canonical for a page: an external syndication original wins unchanged. */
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
