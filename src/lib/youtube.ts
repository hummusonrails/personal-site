/**
 * Request-time (CDN cached) fetch of the latest uploads from the Learn with Ben
 * YouTube channel via the public RSS feed (no API key required).
 *
 * Use the feed's alternate links when they distinguish Shorts. Older feeds
 * use /watch for both formats, so those still need the redirect probe.
 * The homepage has its own offline selection for an unavailable feed.
 */

import { countOpeners, elements, feedXml, find, hasStructure } from '@/lib/feed-xml';

export const CHANNEL = {
  name: 'Learn with Ben',
  handle: '@HummusOnRails',
  url: 'https://www.youtube.com/@HummusOnRails',
  id: 'UC3Ug3f0ZZEBl8RQoFI6YNNQ',
};

export interface YtVideo {
  id: string;
  title: string;
  published: string;
  url: string;
}

interface ChannelVideos {
  videos: YtVideo[];
  shorts: YtVideo[];
  degraded: boolean;
  unavailable: string[];
}

const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL.id}`;

// The feed can briefly keep listing deleted or privated videos; oEmbed
// answers 200 only for videos that are still publicly watchable.
// Fail open: only definitive "gone" statuses drop a video, so transient
// rate limits or outages never wipe live videos from the section.
const GONE_STATUSES = new Set([400, 401, 403, 404]);

async function isAvailable(id: string, markDegraded: () => void): Promise<boolean> {
  try {
    const watchUrl = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${watchUrl}&format=json`,
      { signal: AbortSignal.timeout(8000) }
    );
    void res.body?.cancel().catch(() => {});
    if (!res.ok && !GONE_STATUSES.has(res.status)) markDegraded();
    return res.ok || !GONE_STATUSES.has(res.status);
  } catch {
    markDegraded();
    return true;
  }
}

async function isShort(id: string, markDegraded: () => void): Promise<boolean> {
  try {
    const res = await fetch(`https://www.youtube.com/shorts/${id}`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000),
    });
    void res.body?.cancel().catch(() => {});
    if (res.status !== 200 && res.status !== 303 && res.status !== 302 && res.status !== 301 && res.status !== 307 && res.status !== 308) markDegraded();
    return res.status === 200;
  } catch {
    markDegraded();
    return false;
  }
}

export async function fetchChannelVideos(): Promise<ChannelVideos> {
  let degraded = false;
  const markDegraded = () => { degraded = true; };
  try {
    const res = await fetch(FEED_URL, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`feed ${res.status}`);
    const xml = feedXml(await res.text());
    // A 200 that is not a complete Atom feed (a consent or error page, a body
    // cut off mid-transfer) is a failure, not a channel with no uploads.
    if (!hasStructure(xml, /<feed\b[\s\S]*<\/feed>\s*$/)) throw new Error('feed body is not a complete Atom feed');

    const entries = elements(xml, 'entry');
    if (countOpeners(xml, 'entry') !== entries.length) throw new Error('feed has unclosed entries');
    const shortIds = new Set<string>();
    const watchIds = new Set<string>();
    const all: YtVideo[] = entries.flatMap((entry) => {
      const id = find(entry, /<yt:videoId>([^<]+)<\/yt:videoId>/)?.trim();
      const title = find(entry, /<title>([^<]*)<\/title>/)?.trim();
      const published = find(entry, /<published>([^<]+)<\/published>/)?.trim();
      if (!id || !/^[\w-]+$/.test(id) || !title || !published || !Number.isFinite(Date.parse(published))) return [];
      const link = find(entry, /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/);
      if (link === `https://www.youtube.com/shorts/${id}`) shortIds.add(id);
      if (link === `https://www.youtube.com/watch?v=${id}`) watchIds.add(id);
      return [{
        id,
        title: title.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1')
          .replaceAll('&lt;', '<').replaceAll('&gt;', '>')
          .replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&'),
        published,
        url: `https://www.youtube.com/watch?v=${id}`,
      }];
    });

    // Entries that exist but none of which parse mean the feed shape changed.
    if (entries.length > 0 && all.length === 0) throw new Error('feed entries unparseable');

    const availability = await Promise.all(all.map((v) => isAvailable(v.id, markDegraded)));
    const live = all.filter((_, i) => availability[i]);

    const flags = await Promise.all(live.map(({ id }) => {
      if (shortIds.has(id)) return true;
      if (shortIds.size && watchIds.has(id)) return false;
      return isShort(id, markDegraded);
    }));
    const videos = live.filter((_, i) => !flags[i]).slice(0, 3);
    const shorts = live
      .filter((_, i) => flags[i])
      .slice(0, 6)
      .map((v) => ({ ...v, url: `https://www.youtube.com/shorts/${v.id}` }));

    return { videos, shorts, degraded, unavailable: all.filter((_, i) => !availability[i]).map(v => v.id) };
  } catch (error) {
    console.warn('[youtube] feed unavailable:', (error as Error).message);
    return { videos: [], shorts: [], degraded: true, unavailable: [] };
  }
}
