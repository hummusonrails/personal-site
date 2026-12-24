// one name per page across search console and google analytics and the first-party counts
import type { GoogleSite } from './sites';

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

const literal = (v: string) => v.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

/** re2 pattern for the page's urls in search console on any host of the site */
export function pageRegex(site: GoogleSite, path: string): string {
  const clean = pagePath(path);
  const body = clean === '/' ? '' : literal(encodeURI(clean));
  return `^https?://(${site.hosts.map(literal).join('|')})${body}/?([?#].*)?$`;
}
