// Feed readers key items on <guid>. Every guid this feed has published is a
// permalink on the bare host, so guids keep that form while item and channel
// links use the www origin. @astrojs/rss writes a guid from each item link and
// has no guid option; an item's customData is merged over that guid, so this
// element replaces it rather than adding a second one.
export const FEED_GUID_ORIGIN = 'https://bengreenberg.dev';

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** customData for an item whose link is `path` (a site path such as /blog/slug/). */
export function guidCustomData(path: string): string {
  return `<guid isPermaLink="true">${escapeXml(`${FEED_GUID_ORIGIN}${path}`)}</guid>`;
}
