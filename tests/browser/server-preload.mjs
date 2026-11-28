// Loaded only by the browser regression server. No production switches.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? String(input));
  // Astro's CLI version check is not an application dependency. Keep it offline.
  if (url.href === 'https://registry.npmjs.org/astro/latest') return Response.json({version:'7.4.1'});
  if (['localhost', '127.0.0.1'].includes(url.hostname)) return originalFetch(input, options);
  if (url.href === 'https://www.youtube.com/feeds/videos.xml?channel_id=UC3Ug3f0ZZEBl8RQoFI6YNNQ') return new Response('<feed><entry><yt:videoId>fixture0001</yt:videoId><title>Browser YouTube fixture</title><published>2026-11-28T00:00:00Z</published></entry></feed>');
  if (url.href === 'https://codeplusconduct.substack.com/feed') return new Response('<rss><channel><item><title>Browser newsletter fixture</title><link>https://codeplusconduct.substack.com/p/browser-fixture</link><pubDate>Sat, 28 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>');
  if (url.hostname === 'www.youtube.com' && url.pathname === '/oembed') return new Response('{}');
  if (url.href === 'https://www.youtube.com/shorts/fixture0001') return new Response('', { status: 303 });
  console.error('UNMATCHED_SERVER_REQUEST', url.href);
  throw new Error(`Unmatched server dependency: ${url.href}`);
};
