// Loaded only by the browser regression server. No production switches.
import { substackFeedXml, youtubeFeedXml, youtubeVideos } from './feed-fixtures.mjs';

const originalFetch = globalThis.fetch;
const fixtureShorts = new Set(youtubeVideos.map(v => `https://www.youtube.com/shorts/${v.id}`));
globalThis.fetch = async (input, options) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? String(input));
  // Astro's CLI version check is not an application dependency. Keep it offline.
  if (url.href === 'https://registry.npmjs.org/astro/latest') return Response.json({version:'7.4.1'});
  if (['localhost', '127.0.0.1'].includes(url.hostname)) return originalFetch(input, options);
  if (url.href === 'https://www.youtube.com/feeds/videos.xml?channel_id=UC3Ug3f0ZZEBl8RQoFI6YNNQ') return new Response(youtubeFeedXml());
  if (url.href === 'https://codeplusconduct.substack.com/feed') return new Response(substackFeedXml());
  if (url.hostname === 'www.youtube.com' && url.pathname === '/oembed') return new Response('{}');
  if (fixtureShorts.has(url.href)) return new Response('', { status: 303 });
  console.error('UNMATCHED_SERVER_REQUEST', url.href);
  throw new Error(`Unmatched server dependency: ${url.href}`);
};
