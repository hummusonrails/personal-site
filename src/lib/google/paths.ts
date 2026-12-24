// one name per page across search console and google analytics and the first-party counts
import { SITE_METADATA } from '../../consts';

export const SITE = SITE_METADATA.siteUrl;
/** hosts the first-party analytics count */
export const SITE_HOSTS = ['www.bengreenberg.dev', 'bengreenberg.dev'];

const decode = (v: string) => {
  try {
    return decodeURI(v);
  } catch {
    return v;
  }
};

/** the path without host or query or fragment or trailing slash */
export function pagePath(value: string): string {
  const path = value.replace(/^https?:\/\/[^/?#]*/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  return decode(path) || '/';
}

/** every spelling of a page path that google analytics may have recorded */
export function pathVariants(path: string): string[] {
  const clean = pagePath(path);
  if (clean === '/') return ['/'];
  return [...new Set([clean, encodeURI(clean)].flatMap((p) => [p, `${p}/`]))];
}

/** re2 pattern for the page's urls in search console on either host */
export function pageRegex(path: string): string {
  const clean = pagePath(path);
  const body = clean === '/' ? '' : encodeURI(clean).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  return `^https?://(www\\.)?bengreenberg\\.dev${body}/?([?#].*)?$`;
}
