import { describe, it, expect, vi } from 'vitest';
import { pageMeta } from '@/lib/site-url';
import { GET } from '@/pages/rss.xml.js';

vi.mock('@/functions', () => ({
  fetchAndSortBlogPosts: async () => [
    { id: 'hello-world', title: 'Hello & welcome', date: '2026-01-02', summary: 'Hi', tags: ['js'] },
    { id: 'second-post', title: 'Second', date: '2026-01-01' },
  ],
  excludeDrafts: () => true,
}));

const WWW = 'https://www.bengreenberg.dev';

// Canonicals pointed at the bare host, which 308-redirects to www (board #62).
describe('page canonical and social URLs', () => {
  it.each([
    ['home', { pathname: '/' }, `${WWW}/`, `${WWW}/`],
    ['page without slash', { pathname: '/blog' }, `${WWW}/blog/`, `${WWW}/blog/`],
    ['page with slash', { pathname: '/talks/' }, `${WWW}/talks/`, `${WWW}/talks/`],
    ['markdown path keeps its extension', { pathname: '/index.md' }, `${WWW}/index.md`, `${WWW}/index.md`],
    ['request path cannot name another host', { pathname: '//evil.example/x' }, `${WWW}/evil.example/x/`, `${WWW}/evil.example/x/`],
    ['syndicated original stays canonical', { pathname: '/blog/a/', canonicalUrl: 'https://dev.to/bengreenberg/a-1abc' }, 'https://dev.to/bengreenberg/a-1abc', `${WWW}/blog/a/`],
    ['bare-host override moves to www', { pathname: '/x/', canonicalUrl: 'http://bengreenberg.dev/blog/a/' }, `${WWW}/blog/a/`, `${WWW}/x/`],
    ['protocol-relative own host moves to www', { pathname: '/x/', canonicalUrl: '//bengreenberg.dev/blog/a/' }, `${WWW}/blog/a/`, `${WWW}/x/`],
    ['own-host override drops a nondefault port', { pathname: '/x/', canonicalUrl: 'http://bengreenberg.dev:8080/blog/a/?q=1#top' }, `${WWW}/blog/a/?q=1#top`, `${WWW}/x/`],
    ['www override drops port and credentials', { pathname: '/x/', canonicalUrl: 'https://u:p@www.bengreenberg.dev:8443/blog/a/' }, `${WWW}/blog/a/`, `${WWW}/x/`],
    ['own-host override path cannot name another host', { pathname: '/x/', canonicalUrl: 'https://www.bengreenberg.dev//attacker.example/x?q=1#f' }, `${WWW}//attacker.example/x?q=1#f`, `${WWW}/x/`],
    ['protocol-relative foreign host is verbatim', { pathname: '/x/', canonicalUrl: '//dev.to/a' }, '//dev.to/a', `${WWW}/x/`],
  ])('%s', (_name, input, canonical, url) => {
    const meta = pageMeta(input);
    expect(meta.canonical).toBe(canonical);
    expect(meta.url).toBe(url);
  });

  it('resolves local images on www and leaves foreign images alone', () => {
    expect(pageMeta({ pathname: '/' }).image).toBe(`${WWW}/static/images/twitter-card.png`);
    expect(pageMeta({ pathname: '/', image: 'https://res.cloudinary.com/a.png' }).image).toBe('https://res.cloudinary.com/a.png');
    expect(pageMeta({ pathname: '/', image: 'http://bengreenberg.dev:8080/static/images/a.png' }).image).toBe(`${WWW}/static/images/a.png`);
    expect(pageMeta({ pathname: '/', image: 'https://bengreenberg.dev//attacker.example/a.png' }).image).toBe(`${WWW}//attacker.example/a.png`);
  });
});

// Feed readers key items on <guid>; every published guid is on the bare host.
describe('RSS feed', () => {
  it('links to www and keeps exactly one bare-host permalink guid per item', async () => {
    const xml = await (await GET({ site: new URL(WWW) })).text();
    const header = xml.match(/<channel>(.*?)(?:<item>|<\/channel>)/s)?.[1] ?? '';
    expect([...header.matchAll(/<link>([^<]*)<\/link>/g)].map((m) => m[1])).toEqual([`${WWW}/`]);
    const items = [...xml.matchAll(/<item>(.*?)<\/item>/gs)].map((m) => m[1]);
    expect(items.map((i) => [i.match(/<link>([^<]*)/)?.[1], i.match(/<guid[^>]*>[^<]*<\/guid>/g)])).toEqual([
      [`${WWW}/blog/hello-world/`, ['<guid isPermaLink="true">https://bengreenberg.dev/blog/hello-world/</guid>']],
      [`${WWW}/blog/second-post/`, ['<guid isPermaLink="true">https://bengreenberg.dev/blog/second-post/</guid>']],
    ]);
  });
});
