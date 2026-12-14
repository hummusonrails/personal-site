/**
 * Request-time (CDN cached) fetch of the latest essays from the Code and Conduct
 * Substack via the public RSS feed (no API key required).
 *
 * The enclosure element usually carries the post cover image, but
 * podcast episodes ship an mp3 enclosure instead, so only image
 * enclosures are kept as covers.
 *
 * Every failure degrades to an empty list so the page never breaks
 * on Substack hiccups; the homepage then renders just the subscribe
 * card.
 */

import { SITE_METADATA } from '@/consts';
import { countOpeners, elements, feedXml, find, hasStructure } from '@/lib/feed-xml';

const BASE_URL = SITE_METADATA.substack.replace(/\/$/, '');

export const NEWSLETTER = {
  name: 'Code and Conduct',
  url: BASE_URL,
  subscribeUrl: `${BASE_URL}/subscribe`,
};

export interface SubstackPost {
  title: string;
  subtitle: string;
  url: string;
  published: string;
  cover: string | null;
}

const FEED_URL = `${NEWSLETTER.url}/feed`;

// RSS supplies the original publication artwork, often a 1536px PNG.
// Ask Substack's image CDN for card sizes only for its own public uploads.
export function coverSrcSet(cover: string): string | undefined {
  if (!cover.startsWith('https://substack-post-media.s3.amazonaws.com/public/images/')) return;
  return [480, 640, 960].map(width =>
    `https://substackcdn.com/image/fetch/w_${width},c_limit,f_webp,q_auto:good,fl_progressive:steep/${encodeURIComponent(cover)} ${width}w`
  ).join(', ');
}

function unwrapCdata(value: string): string {
  return value.replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim();
}

export async function fetchLatestPostsResult(limit = 3): Promise<{ items: SubstackPost[]; degraded: boolean }> {
  try {
    const res = await fetch(FEED_URL, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`feed ${res.status}`);
    const xml = feedXml(await res.text());
    // A 200 that is not a complete RSS channel (an HTML error page, a captcha,
    // a body cut off mid-transfer) is a failure, not an empty newsletter.
    if (!hasStructure(xml, /<rss\b[\s\S]*<channel\b[\s\S]*<\/channel>\s*<\/rss>\s*$/)) throw new Error('feed body is not a complete RSS channel');

    const items = elements(xml, 'item');
    if (countOpeners(xml, 'item') !== items.length) throw new Error('feed has unclosed items');
    const posts: SubstackPost[] = items.flatMap((item) => {
      const title = find(item, /<title>([\s\S]*?)<\/title>/);
      const url = find(item, /<link>([\s\S]*?)<\/link>/);
      const published = find(item, /<pubDate>([\s\S]*?)<\/pubDate>/);
      if (!title || !url || !published || !Number.isFinite(Date.parse(published))) return [];
      const href = unwrapCdata(url);
      if (!/^https?:\/\//i.test(href)) return [];

      const subtitle = find(item, /<description>([\s\S]*?)<\/description>/) ?? '';
      // Attribute order inside <enclosure> is not guaranteed, so pull
      // url and type out of the tag independently.
      const enclosureTag = find(item, /<enclosure\b[^>]*>/);
      const enclosureUrl = enclosureTag?.match(/url="([^"]+)"/)?.[1];
      const enclosureType = enclosureTag?.match(/type="([^"]+)"/)?.[1];
      const cover = enclosureUrl?.startsWith('https://') && enclosureType?.startsWith('image/') ? enclosureUrl : null;

      return [{
        title: unwrapCdata(title),
        subtitle: unwrapCdata(subtitle),
        url: href,
        published,
        cover,
      }];
    });

    // Items that exist but none of which parse mean the feed shape changed.
    if (items.length > 0 && posts.length === 0) throw new Error('feed items unparseable');

    return { items: posts.slice(0, limit), degraded: false };
  } catch (error) {
    console.warn('[substack] feed unavailable, rendering subscribe card only:', (error as Error).message);
    return { items: [], degraded: true };
  }
}

// Preserve the profile reader API.
export async function fetchLatestPosts(limit = 3): Promise<SubstackPost[]> {
  return (await fetchLatestPostsResult(limit)).items;
}
