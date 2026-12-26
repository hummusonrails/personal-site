import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import { beforeAll, expect, test } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { mediaPhotos, bios, photoUsage } from '@/data/media';
import remoteImages from '@/data/article-images.json';
import { PROFILE } from '@/data/profile';
import { SITE_ORIGIN } from '@/lib/site-url';

const root = '.vercel/output/static';
const read = (path: string) => readFileSync(root + path, 'utf8');
const documentAt = (path: string) => parseHTML(read(path + '/index.html')).document;
const graph = (doc: Document) => JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!)['@graph'];
const meta = (doc: Document, name: string) => doc.querySelector(`meta[property="${name}"],meta[name="${name}"]`)?.getAttribute('content');
const href = (doc: Document, selector: string) => doc.querySelector(selector)?.getAttribute('href');

interface Post {
  slug: string;
  title: string;
  date: string;
  url: string;
  canonical: string;
  markdown: string;
}

let posts: Post[];
let app: { fetch(request: Request): Promise<Response> };
const get = (path: string) => app.fetch(new Request(new URL(path, SITE_ORIGIN)));

beforeAll(async () => {
  posts = JSON.parse(read('/api/posts.json'));
  const entry = pathToFileURL('.vercel/output/functions/_render.func/dist/server/entry.mjs');
  app = (await import(/* @vite-ignore */ entry.href)).default;
});

test('the home, profile, book and collections identify their actual subjects', async () => {
  const home = parseHTML(await (await get('/')).text()).document;
  const personId = PROFILE.canonical + '#ben';
  const about = graph(documentAt('/about'));
  expect(graph(home)).toContainEqual(expect.objectContaining({ '@type': 'WebSite', url: SITE_ORIGIN + '/' }));
  expect(about).toContainEqual(expect.objectContaining({ '@type': 'ProfilePage', mainEntity: { '@id': personId } }));
  expect(about).toContainEqual(expect.objectContaining({ '@type': 'Person', '@id': personId, name: PROFILE.name }));
  const book = documentAt('/book');
  expect(graph(book)).toContainEqual(expect.objectContaining({
    '@type': 'Book', isbn: PROFILE.book.isbn, name: PROFILE.book.title, author: { '@id': personId },
  }));
  expect(meta(book, 'book:isbn')).toBe(PROFILE.book.isbn);
  for (const path of ['/blog', '/tags', '/talks', '/projects']) {
    const page = graph(documentAt(path)).find((item: any) => item['@type'] === 'CollectionPage');
    expect(page.mainEntity['@type'], path).toBe('ItemList');
    expect(page.mainEntity.itemListElement.length).toBeGreaterThan(0);
  }
});

test('each article has a byline, canonical source, matching dates, social card and Markdown alternative', async () => {
  expect(posts.length).toBeGreaterThan(0);
  for (const post of posts) {
    const doc = documentAt('/blog/' + post.slug);
    const article = graph(doc).find((item: any) => item['@type'] === 'BlogPosting');
    expect(href(doc, 'link[rel=canonical]'), post.slug).toBe(post.canonical);
    expect(meta(doc, 'og:type')).toBe('article');
    expect(meta(doc, 'og:url')).toBe(post.url);
    expect(meta(doc, 'article:published_time')).toBe(post.date);
    expect(meta(doc, 'twitter:image')).toBe(meta(doc, 'og:image'));
    expect(article).toMatchObject({
      headline: post.title, url: post.canonical, datePublished: post.date, image: meta(doc, 'og:image'),
    });
    expect(article.author[0].name).toBeTruthy();
    expect(href(doc, 'link[type="text/markdown"][rel="alternate"]')).toBe(post.markdown);
    const response = await get(post.markdown);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/markdown');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(response.headers.get('Link')).toBe(`<${post.canonical}>; rel="canonical"`);
    const markdown = await response.text();
    expect(markdown.startsWith('# ' + post.title + '\n\nBy ' + article.author[0].name), post.slug).toBe(true);
    expect(markdown).toContain(post.canonical);
    expect(markdown.trim().split('\n').length).toBeGreaterThan(5);
  }
  expect((await get('/blog/does-not-exist.md')).status).toBe(404);
});

test('the sitemap lists only local originals and the reader index links to recent articles', async () => {
  const sitemap = read('/sitemap-0.xml');
  const llms = await (await get('/llms.txt')).text();
  expect(llms).toContain(PROFILE.canonical + 'index.md');
  expect(llms).toContain(SITE_ORIGIN + '/api/posts.json');
  expect(llms).toContain(posts[0].markdown);
  expect(sitemap).not.toMatch(/bengreenberg\.dev\/(?:admin|api|agent-profile|previews|search|404)(?:\/|<)/);
  for (const post of posts) {
    expect(sitemap.includes('<loc>' + post.url + '</loc>'), post.slug).toBe(post.canonical === post.url);
  }
  for (const path of ['/search', '/404']) {
    const doc = parseHTML(await (await get(path)).text()).document;
    expect(meta(doc, 'robots'), path).toContain('noindex');
    expect(doc.querySelector('script[type="application/ld+json"]')).toBeNull();
  }
});

test('public pages have distinct metadata, one h1, an unbroken outline and working local links', () => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  const paths = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(path => /^(about|blog|book|devrel|media|projects|tags|talks)\/.*index\.html$/.test(path));
  for (const path of paths) {
    const doc = parseHTML(read('/' + path)).document;
    const description = meta(doc, 'description')!;
    expect(doc.title, path).toBeTruthy();
    expect(description, path).toBeTruthy();
    expect(titles.has(doc.title), doc.title).toBe(false);
    expect(descriptions.has(description), description).toBe(false);
    titles.add(doc.title);
    descriptions.add(description);
    expect(doc.querySelectorAll('main h1'), path).toHaveLength(1);
    let previous = 0;
    for (const heading of doc.querySelectorAll('main :is(h1,h2,h3,h4,h5,h6)')) {
      const level = Number(heading.tagName[1]);
      expect(level, path).toBeLessThanOrEqual(previous + 1);
      previous = level;
    }
    for (const img of doc.querySelectorAll('.prose img, .prose iframe')) {
      const cover = img.matches('.prose > p:first-child > img:first-child');
      expect(img.getAttribute('loading'), path).toBe(cover ? 'eager' : 'lazy');
      const src = img.getAttribute('src')!;
      if (src.startsWith('/') || Object.hasOwn(remoteImages, src)) {
        expect(Number(img.getAttribute('width')), path).toBeGreaterThan(0);
        expect(Number(img.getAttribute('height')), path).toBeGreaterThan(0);
      }
      if (img.matches('img[src$=".gif"]')) expect(img.closest('details:not([open])')?.querySelector('summary'), path).toBeTruthy();
    }
    for (const el of doc.querySelectorAll('a[href], img[src]')) {
      const url = new URL(el.getAttribute('href') || el.getAttribute('src')!, SITE_ORIGIN + '/' + path);
      if (url.origin !== SITE_ORIGIN || !/^\/(blog|tags|static|previews)\//.test(url.pathname) || url.pathname.endsWith('.md')) continue;
      expect(existsSync(root + decodeURIComponent(url.pathname)), path + ' links to ' + url.href).toBe(true);
    }
  }
  expect(documentAt('/tags').querySelectorAll('a.tag').length).toBeGreaterThan(0);
});

test('photo previews are smaller than the originals that visitors can still download', () => {
  const photos = documentAt('/media').querySelectorAll('a.mk-photo[download]');
  expect(photos).toHaveLength(mediaPhotos.length);
  for (const photo of photos) {
    const full = photo.getAttribute('href')!;
    const preview = photo.querySelector('img')!.getAttribute('src')!;
    expect(preview).toMatch(/^\/previews\//);
    expect(statSync(root + preview).size).toBeLessThan(statSync(root + full).size);
  }
});

test('the downloadable kit has the same originals, usage terms and bios as the media page', () => {
  const doc = documentAt('/media');
  const zip = href(doc, 'a[download][href$=".zip"]');
  expect(zip).toBe('/ben-greenberg-media-kit.zip');
  const files = unzipSync(readFileSync(root + zip));
  expect(Object.keys(files)).toHaveLength(mediaPhotos.length + bios.length + 1);
  expect(strFromU8(files['Read me.txt'])).toContain(photoUsage);
  for (const { file } of mediaPhotos) {
    const original = readFileSync(root + '/static/images/' + file);
    expect(original.equals(files['Photos/' + file]), file).toBe(true);
  }
  expect(doc.querySelectorAll('.mk-copy')).toHaveLength(bios.length);
  const paragraphs = doc.querySelectorAll('.mk-bio .tile-body');
  bios.forEach(({ label, text }, index) => {
    expect(strFromU8(files['Bios/' + label + '.txt']).trim()).toBe(text);
    expect(paragraphs[index].textContent).toBe(text);
  });
});
