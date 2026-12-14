// Server-side feed inputs for the browser regression. The preload serves these to the
// dev server and journeys.mjs asserts the rendered cards against the same records, so a
// run that silently reaches the live feeds fails instead of passing on whatever is current.
export const youtubeVideos = [
  { id: 'fixture0001', title: 'Browser YouTube fixture one', published: '2026-11-28T00:00:00Z' },
  { id: 'fixture0002', title: 'Browser YouTube fixture two', published: '2026-11-21T00:00:00Z' },
  { id: 'fixture0003', title: 'Browser YouTube fixture three', published: '2026-11-14T00:00:00Z' },
];

export const substackPosts = [
  { title: 'Browser newsletter fixture one', link: 'https://codeplusconduct.substack.com/p/browser-fixture-one', pubDate: 'Sat, 28 Nov 2026 00:00:00 GMT' },
  { title: 'Browser newsletter fixture two', link: 'https://codeplusconduct.substack.com/p/browser-fixture-two', pubDate: 'Sat, 21 Nov 2026 00:00:00 GMT' },
  { title: 'Browser newsletter fixture three', link: 'https://codeplusconduct.substack.com/p/browser-fixture-three', pubDate: 'Sat, 14 Nov 2026 00:00:00 GMT' },
];

export const youtubeFeedXml = () =>
  `<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">${youtubeVideos.map(v =>
    `<entry><yt:videoId>${v.id}</yt:videoId><title>${v.title}</title><published>${v.published}</published></entry>`).join('')}</feed>`;

export const substackFeedXml = () =>
  `<rss version="2.0"><channel>${substackPosts.map(p =>
    `<item><title>${p.title}</title><link>${p.link}</link><pubDate>${p.pubDate}</pubDate></item>`).join('')}</channel></rss>`;
