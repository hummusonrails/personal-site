import { afterEach, expect, test, vi } from 'vitest';
import { fetchChannelVideos } from '@/lib/youtube';
import { coverSrcSet } from '@/lib/substack';

const entry = (id: string, title: string, link = 'watch?v=') => `
<entry>
  <yt:videoId>${id}</yt:videoId>
  <title>${title}</title>
  <link rel="alternate" href="https://www.youtube.com/${link}${id}" />
  <published>2026-11-28T17:00:00Z</published>
</entry>`;

function feed(entries: string[], status: Record<string, number> = {}) {
  const requests = vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.pathname === '/feeds/videos.xml') return new Response('<feed>' + entries.join('') + '</feed>');
    if (url.pathname === '/oembed') {
      const id = new URL(url.searchParams.get('url')!).searchParams.get('v')!;
      return new Response('{}', { status: status[id] ?? 200 });
    }
    if (url.pathname.startsWith('/shorts/')) return new Response(null, { status: 303 });
    throw new Error('Unexpected request');
  });
  vi.stubGlobal('fetch', requests);
  return requests;
}

afterEach(() => vi.unstubAllGlobals());

test('explicit Shorts and watch links avoid a second round trip for each video', async () => {
  const requests = feed([
    entry('video-id_01', 'A &amp; B'),
    entry('short-id_01', '<![CDATA[A < B]]>', 'shorts/'),
  ]);
  const result = await fetchChannelVideos();
  expect(result.degraded).toBe(false);
  expect(result.videos).toMatchObject([{ id: 'video-id_01', title: 'A & B' }]);
  expect(result.shorts).toMatchObject([{ url: 'https://www.youtube.com/shorts/short-id_01', title: 'A < B' }]);
  expect(requests).toHaveBeenCalledTimes(3);
});

test('unavailable videos stay out of the selection and transient oEmbed errors preserve the link', async () => {
  const requests = feed([
    entry('taken-down1', 'Gone'), entry('rate-limit1', 'Still here'), entry('untrusted/path', 'Bad ID'),
  ], { 'taken-down1': 404, 'rate-limit1': 429 });
  const result = await fetchChannelVideos();
  expect(result.degraded).toBe(true);
  expect(result.unavailable).toEqual(['taken-down1']);
  expect(result.videos.map(v => v.id)).toEqual(['rate-limit1']);
  expect(requests).toHaveBeenCalledTimes(4);
});

test('only Substack uploads are sent to its image resizing service', () => {
  const cover = 'https://substack-post-media.s3.amazonaws.com/public/images/cover.png';
  const set = coverSrcSet(cover);
  expect(set).toContain('w_640,c_limit,f_webp');
  expect(set).toContain(encodeURIComponent(cover));
  expect(coverSrcSet('https://example.com/public/images/cover.png')).toBeUndefined();
});
