import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import matter from 'gray-matter';
import { execFileSync } from 'node:child_process';
import { substackPosts, youtubeVideos } from './feed-fixtures.mjs';

const base = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:4356';
const browser = await chromium.launch({ headless: true, args: ['--renderer-process-limit=1', '--num-raster-threads=2', '--mute-audio', '--enable-unsafe-swiftshader'] });
const results = [];
const headings = { '/blog': 'Articles & essays', '/talks': 'Conference talks', '/projects': 'Developer Workshops', '/book': 'Vector Search with JavaScript', '/about': 'About Ben', '/media': 'Media kit' };
const sections = [['Speaking', '/talks'], ['Writing', '/blog'], ['Workshops', '/projects'], ['Book', '/book'], ['About', '/about'], ['Media kit', '/media']];
const posts = (await Promise.all((await readdir('src/content/blog')).filter(f => f.endsWith('.md')).map(async file => {
  const { data } = matter(await readFile(`src/content/blog/${file}`, 'utf8'));
  return { title: data.title, date: new Date(data.date).toISOString().slice(0, 10), draft: data.draft, href: `/blog/${file.replace(/\.md$/, '')}` };
}))).filter(p => !p.draft).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
assert.equal(new Set(posts.map(p => p.href)).size, 3);
const recording = (await Promise.all((await readdir('src/content/talks')).filter(f => f.endsWith('.md')).map(async file => matter(await readFile(`src/content/talks/${file}`, 'utf8')).data)))
  .sort((a,b) => new Date(b.date) - new Date(a.date)).find(t => new Date(t.date).getFullYear() >= 2022 && /(?:youtube\.com\/(?:watch\?v=|live\/|embed\/)|youtu\.be\/)/.test(t.link));
assert.ok(recording, 'Known recording metadata exists');


async function context(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', ...options });
  ctx.setDefaultTimeout(8000);
  await ctx.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === base) return route.continue();
    // External destinations are controlled fixtures, never live network or a mail client.
    if (request.resourceType() === 'document') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Controlled external destination</title><button>Fixture player control</button>' });
    if (request.resourceType() === 'image') return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6U9sAAAAASUVORK5CYII=', 'base64') });
    return route.fulfill({ status: 204, body: '' });
  });
  return ctx;
}
async function run(name, fn, options) {
  const ctx = await context(options);
  try { await fn(ctx); results.push({ name, status: 'PASS' }); console.log('PASS', name); }
  catch (error) { results.push({ name, status: 'FAIL', error: error.stack }); console.log('FAIL', name, error.message); }
  finally { await ctx.close(); }
}
async function go(page, path) { const res = await page.goto(base + path); assert.equal(res.status(), 200, path); }
async function checkArticle(page, article) {
  const anchor = page.locator('.desk-posts a').filter({ hasText: article.title });
  const href = await anchor.getAttribute('href');
  assert.ok(href?.trim(), `${article.title}: missing/empty href`);
  const [res] = await Promise.all([page.waitForNavigation(), anchor.click()]);
  assert.equal(res.status(), 200, `${article.title}: HTTP ${res.status()}`);
  assert.equal(new URL(page.url()).pathname.replace(/\/$/, ''), article.href);
  assert.ok((await page.locator('#main-content h1').textContent()).replace(/\s+/g, ' ').includes(article.title));
  return res;
}
async function checkBook(page, ctx) {
  const book = page.locator('.desk-book');
  assert.equal(await book.getAttribute('href'), '/book');
  const [response] = await Promise.all([page.waitForNavigation(), book.click()]);
  assert.equal(response.status(), 200, 'Book: HTTP '+response.status());
  assert.equal(new URL(page.url()).pathname, '/book');
  const buy = page.locator('a[href="https://pragprog.com/titles/bgvector/vector-search-with-javascript/"]').first();
  assert.ok(await buy.isVisible());
  const [popup] = await Promise.all([ctx.waitForEvent('page'), buy.click()]);
  await popup.waitForLoadState(); assert.equal(await popup.title(), 'Controlled external destination');
  assert.equal(popup.url(), 'https://pragprog.com/titles/bgvector/vector-search-with-javascript/');
  await popup.close();
}
// Each island must render every fixture record in feed order. Live feed content fails here.
const feedCards = [
  { card: '.yt-card', title: '.yt-card-title', records: youtubeVideos.map(v => ({ title: v.title, href: `https://www.youtube.com/watch?v=${v.id}`, date: new Date(v.published).toISOString() })) },
  { card: '.cc-card', title: '.cc-card-title', records: substackPosts.map(p => ({ title: p.title, href: p.link, date: new Date(p.pubDate).toISOString() })) },
];
async function checkFeedCards(page) {
  for (const { card, title, records } of feedCards) {
    const cards = page.locator(card);
    // The initial page already has local selections. Wait for the live refresh.
    await cards.filter({ hasText: records[0].title }).waitFor();
    assert.equal(await cards.count(), records.length, `${card} count`);
    for (const [i, record] of records.entries()) {
      const item = cards.nth(i);
      assert.equal(await item.getAttribute('href'), record.href, `${card} ${i} href`);
      assert.equal((await item.locator(title).textContent()).trim(), record.title, `${card} ${i} title`);
      assert.equal(await item.locator('time').getAttribute('datetime'), record.date, `${card} ${i} date`);
      assert.ok((await item.locator('time').textContent()).trim(), `${card} ${i} date text`);
      if (card === '.yt-card') {
        const img = item.locator('img');
        assert.equal(await img.getAttribute('src'), `https://i.ytimg.com/vi/${youtubeVideos[i].id}/hqdefault.jpg`);
        await img.scrollIntoViewIfNeeded();
        await img.evaluate(el => el.decode());
      }
    }
  }
}
for (const js of [true, false]) await run(`local YouTube thumbnails with ${js ? 'a blocked island' : 'JavaScript disabled'}`, async ctx => {
  await ctx.route('**/_server-islands/YouTubeFeed*', route => route.abort());
  const page = await ctx.newPage();
  await go(page, '/');
  if (!js) assert.ok(await page.locator('.site-nav-links').isVisible(), 'no-script navigation');
  for (const [selector, count] of [['.yt-card', 3], ['.yt-short', 6]]) {
    const cards = page.locator(selector);
    assert.equal(await cards.count(), count);
    for (const card of await cards.all()) {
      const url = new URL(await card.getAttribute('href'));
      const id = url.searchParams.get('v') ?? url.pathname.split('/').pop();
      const image = card.locator('img');
      assert.equal(await image.getAttribute('src'), `/static/images/youtube/${id}.jpg`);
      await image.scrollIntoViewIfNeeded();
      const loaded = await image.evaluate(async img => {
        await img.decode();
        return [new URL(img.currentSrc).pathname, img.naturalWidth, img.naturalHeight];
      });
      assert.deepEqual(loaded, [`/previews/youtube-${id}.avif`, ...(selector === '.yt-short' ? [203, 360] : [480, 270])]);
    }
  }
}, { javaScriptEnabled: js, viewport: { width: 375, height: 812 } });

async function startRecording(page) {
  // Before the archive has been enhanced, the poster is a direct link to YouTube.
  await page.locator('#watch-only').waitFor({ state: 'visible' });
  assert.equal(await page.locator('iframe').count(), 0, 'player does not load before activation');
  const poster = page.getByRole('link', { name: /^Play recording of/ });
  assert.equal(await poster.getAttribute('href'), recording.link);
  await poster.focus();
  await page.keyboard.press('Enter');
  await page.frameLocator('#video-player').getByRole('button', { name: 'Fixture player control' }).waitFor();
  assert.equal(await page.locator('#video-player').getAttribute('title'), `${recording.presentation} - ${recording.conference}`);
}
await run('reader journey: three dated articles and published book', async ctx => {
  const page = await ctx.newPage(); await go(page, '/');
  assert.equal(await page.locator('.desk-posts a').count(), 3);
  await checkFeedCards(page);
  for (const article of posts) {
    const anchor = page.locator('.desk-posts a').filter({ hasText: article.title });
    assert.equal(await anchor.getAttribute('href'), article.href);
    assert.ok((await anchor.locator('time').getAttribute('datetime')).startsWith(article.date));
    await checkArticle(page, article);
    await go(page, '/');
  }
  await checkBook(page, ctx);
});
for (const fault of ['404', 'absent', 'empty']) await run(`negative article diagnostic: ${fault}`, async ctx => {
  const page = await ctx.newPage(); await go(page, '/'); const article = posts[0];
  if (fault === '404') await ctx.route(base + article.href, route => route.fulfill({ status: 404, body: 'Controlled article not found' }));
  else await page.locator('.desk-posts a').filter({ hasText: article.title }).evaluate((el, f) => f === 'absent' ? el.removeAttribute('href') : el.setAttribute('href', ''), fault);
  const reason = fault === '404' ? 'HTTP 404' : 'missing/empty href';
  await assert.rejects(() => checkArticle(page, article), error => error.message.includes(`${article.title}: ${reason}`));
  console.log(`${article.title}: ${reason} (expected diagnostic)`);
  for (const other of posts.slice(1)) { await go(page, '/'); await checkArticle(page, other); }
  await go(page, '/'); await checkBook(page, ctx);
});
await run('feed fallback destinations and general contact exact href', async ctx => {
  const page = await ctx.newPage(); await go(page, '/');
  for (const [selector, href] of [['.yt-head a', 'https://www.youtube.com/@HummusOnRails'], ['.cc-head a', 'https://codeplusconduct.substack.com/subscribe']]) {
    const link = page.locator(selector); assert.equal(await link.getAttribute('href'), href);
    const [popup] = await Promise.all([ctx.waitForEvent('page'), link.click()]); await popup.waitForLoadState();
    assert.equal(popup.url(), href); assert.equal(await popup.title(), 'Controlled external destination'); await popup.close();
  }
  assert.equal(await page.locator('footer a[href^="mailto:"]').getAttribute('href'), 'mailto:ben@yalladevrel.com');
});
await run('organizer and all shared navigation pairs', async ctx => {
  const page = await ctx.newPage(); await go(page, '/');
  assert.equal(await page.locator('#main-content').getByRole('link', { name: 'Invite me to speak' }).getAttribute('href'), '/invite');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Speaking', exact: true }).click();
  await startRecording(page);
  assert.equal(await page.locator('#main-content').getByRole('link', { name: 'Invite me to speak' }).getAttribute('href'), '/invite');
  const [media] = await Promise.all([page.waitForNavigation(), page.getByRole('link', { name: 'Speaker bio & photos' }).click()]);
  assert.equal(media.status(), 200, 'Media kit: HTTP '+media.status());
  assert.equal(new URL(page.url()).pathname, '/media');
  assert.equal((await page.locator('#main-content h1').textContent()).replace(/\s+/g, ' ').trim(), 'Media kit');
  for (const [, source] of sections) for (const [label, target] of sections) {
    await go(page, source); const link = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: label, exact: true });
    assert.equal(await link.getAttribute('href'), target);
    await Promise.all([page.waitForURL(url => url.pathname.replace(/\/$/, '') === target), link.click()]);
    assert.equal(new URL(page.url()).pathname.replace(/\/$/, ''), target);
    assert.equal((await page.locator('#main-content h1').textContent()).replace(/\s+/g, ' ').trim(), headings[target]);
  }
});
const expectedColors = {
  light: { body: ['rgb(20, 20, 23)', 'rgb(255, 255, 255)'], shell: ['rgb(23, 23, 26)', 'rgb(247, 245, 240)'] },
  dark: { body: ['rgb(245, 239, 230)', 'rgb(20, 19, 17)'], shell: ['rgb(250, 248, 242)', 'rgb(11, 12, 16)'] },
};
async function checkTheme(page, theme, phase) {
  assert.equal(await page.locator('html').getAttribute('data-theme'), theme, phase);
  const colors = await page.evaluate(() => Object.fromEntries([['body','body'],['shell','.site-shell'],['nav','.site-nav']].map(([name,sel]) => {
    const style = getComputedStyle(document.querySelector(sel)); return [name,[style.color,style.backgroundColor]];
  })));
  console.log('COLORS', theme, new URL(page.url()).pathname, phase, JSON.stringify(colors));
  // Each cinematic opening shares a transparent nav in both reading themes.
  const path = new URL(page.url()).pathname;
  const nav = path === '/' || !!headings[path]
    ? ['rgb(255, 250, 241)', 'rgba(0, 0, 0, 0)'] : expectedColors[theme].shell;
  assert.deepEqual(colors, { ...expectedColors[theme], nav }, phase);
}
for (const theme of ['dark', 'light']) await run(`theme persistence and computed colours: ${theme}`, async () => {
  const ctx = await context({ colorScheme: theme === 'dark' ? 'light' : 'dark' });
  try {
    const page = await ctx.newPage(); await go(page, '/'); await page.locator('#theme-toggle').click();
    await checkTheme(page, theme, 'immediately after toggle');
    for (const [label, target] of sections) {
      await Promise.all([page.waitForURL(url => url.pathname.replace(/\/$/, '')===target), page.getByRole('navigation', { name:'Main' }).getByRole('link', {name:label,exact:true}).click()]);
      assert.equal(new URL(page.url()).pathname.replace(/\/$/, ''), target);
      await checkTheme(page, theme, 'after navigation');
      await page.reload();
      await checkTheme(page, theme, 'after reload');
    }
  } finally { await ctx.close(); }
});
for (const width of [1280, 375]) await run(`keyboard tab and reverse order, menu/player boundaries: ${width}`, async () => {
  const ctx = await context({ viewport: { width, height: width === 375 ? 812 : 800 } });
  try {
    const page = await ctx.newPage(); await go(page, '/'); await page.clock.install();
    await page.locator('.desk-posts a').first().focus();
    for (let i = 1; i < posts.length; i++) { await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').getAttribute('href'), posts[i].href); }
    await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').getAttribute('class'), 'desk-book');
    await page.keyboard.press('Shift+Tab'); assert.equal(await page.locator(':focus').getAttribute('href'), posts.at(-1).href);
    await go(page, '/');

    await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').getAttribute('class'), 'journal-skip');
    await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').getAttribute('class'), 'site-wordmark');
    await page.keyboard.press('Tab');
    if (width === 375) {
      assert.equal(await page.locator(':focus').getAttribute('id'), 'site-nav-burger');
      await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').getAttribute('class'), 'journal-button');
      await page.keyboard.press('Shift+Tab'); assert.equal(await page.locator(':focus').getAttribute('id'), 'site-nav-burger');
      await page.keyboard.press('Enter'); assert.equal(await page.locator('#site-nav-burger').getAttribute('aria-expanded'), 'true');
      await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').textContent(), 'Speaking');
      await page.keyboard.press('Shift+Tab'); assert.equal(await page.locator(':focus').getAttribute('id'), 'site-nav-burger');
      await page.keyboard.press('Escape'); assert.equal(await page.locator('#site-nav-burger').getAttribute('aria-expanded'), 'false');
      await page.keyboard.press('Enter'); await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Speaking', exact: true }).focus();
      await Promise.all([page.waitForURL(base + '/talks'), page.keyboard.press('Enter')]); assert.equal(new URL(page.url()).pathname, '/talks');
      assert.equal(await page.locator('#site-nav-burger').getAttribute('aria-expanded'), 'false');
    } else {
      assert.equal(await page.locator(':focus').textContent(), 'Speaking');
      for (const label of ['Writing', 'Workshops', 'Book', 'About', 'Media kit']) { await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').textContent(), label); }
      await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').getAttribute('id'), 'theme-toggle');
      await page.keyboard.press('Shift+Tab'); assert.equal(await page.locator(':focus').textContent(), 'Media kit');
      await go(page, '/talks');
    }
    const invitation = page.locator('#main-content').getByRole('link', { name: 'Invite me to speak' }); await invitation.focus();
    await page.keyboard.press('Tab'); assert.equal(await page.locator(':focus').getAttribute('href'), '/media');
    await page.keyboard.press('Shift+Tab'); assert.equal(await page.locator(':focus').getAttribute('href'), '/invite');
    await startRecording(page);
    const frame = page.locator('#video-player'); await frame.focus();
    await page.keyboard.press('Tab'); // enters controlled iframe control
    assert.equal(await page.frameLocator('#video-player').getByRole('button', {name:'Fixture player control'}).evaluate(el=>el===el.ownerDocument.activeElement), true);
    await page.keyboard.press('Tab'); // Direct link stays usable if the embed is blocked.
    assert.equal(await page.locator(':focus').getAttribute('id'), 'recording-source');
    assert.equal(await page.locator(':focus').getAttribute('href'), recording.link);
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').evaluate(el => el.classList.contains('talk-card')), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'recording-source');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'video-player');
    assert.equal(await page.frameLocator('#video-player').getByRole('button', {name:'Fixture player control'}).evaluate(el=>el===el.ownerDocument.activeElement), true);
  } finally { await ctx.close(); }
});
for (const width of [1280, 375]) for (const theme of ['light', 'dark']) await run(`iframe five-point hit test ${width} ${theme}`, async () => {
  const ctx = await context({ viewport: { width, height: width === 375 ? 812 : 800 }, colorScheme: theme });
  try {
    const page = await ctx.newPage(); await go(page, '/talks');
    await startRecording(page);
    for (const cycle of width === 375 ? [false, true] : [false]) {
      if (cycle) { await page.locator('#site-nav-burger').click(); await page.keyboard.press('Escape'); }
      const frame = page.locator('#video-player'); await frame.scrollIntoViewIfNeeded();
      await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; const r = document.querySelector('#video-player').getBoundingClientRect(); window.scrollBy(0, r.top - 100); });
      const samples = await frame.evaluate(el => {
        const r = el.getBoundingClientRect();
        return { width: r.width, height: r.height, hits: [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]].map(([x, y]) => ({ x, y, match: document.elementFromPoint(x, y) === el, hit: document.elementFromPoint(x, y)?.tagName })) };
      });
      assert.ok(samples.width > 0 && samples.height > 0); assert.ok(samples.hits.every(p => p.match), JSON.stringify(samples));
    }
  } finally { await ctx.close(); }
});
await run('skip link, keyboard site guide and on-demand article list on a small screen', async ctx => {
  const page = await ctx.newPage();
  const dataRequests = [];
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (/^\/api\/(posts|talks)\.json$/.test(path)) dataRequests.push(path);
  });
  await go(page, '/');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'main-content');
  const toggle = page.locator('#chat-widget-toggle');
  await toggle.focus();
  await page.keyboard.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'chat-input');
  assert.deepEqual(dataRequests, []);
  await page.keyboard.type('Show recent blog posts');
  await page.keyboard.press('Enter');
  const result = page.getByRole('log').getByRole('link', { name: posts[0].title });
  assert.equal(await result.getAttribute('href'), posts[0].href);
  assert.deepEqual(dataRequests, ['/api/posts.json']);
  const bounds = await page.locator('.cw-panel').boundingBox();
  assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 320 && bounds.y + bounds.height <= 568);
  await page.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'chat-widget-toggle');
}, { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });

await run('shared guide questions render without scripts', async ctx => {
  const page = await ctx.newPage();
  await go(page, '/?prompt=Show%20recent%20blog%20posts');
  const result = page.getByRole('log').getByRole('link', { name: posts[0].title });
  assert.ok(await result.isVisible());
  assert.equal(await result.getAttribute('href'), posts[0].href);
  assert.equal(await page.locator('#chat-input').isVisible(), false);
}, { javaScriptEnabled: false });

await run('theme and navigation still work when storage is blocked', async ctx => {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  });
  await go(page, '/');
  const theme = page.locator('#theme-toggle');
  assert.equal(await theme.getAttribute('aria-pressed'), 'false');
  await theme.click();
  assert.equal(await theme.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.deepEqual(errors, []);
});

await run('selecting a second recording replaces the player and updates its name', async ctx => {
  const page = await ctx.newPage();
  await go(page, '/talks');
  await startRecording(page);
  await page.getByLabel('Playable on this page').check();
  const card = page.locator('.talk-card[data-youtube-id]:visible').nth(1);
  const id = await card.getAttribute('data-youtube-id');
  const name = await card.locator('h3').textContent();
  await card.focus();
  await page.keyboard.press('Enter');
  const video = page.locator('#video-player');
  assert.equal(await video.count(), 1);
  assert.equal(new URL(await video.getAttribute('src')).pathname, '/embed/' + id);
  assert.ok((await video.getAttribute('title')).includes(name));
  assert.equal(await page.locator('#current-talk-title').textContent(), name);
  assert.equal(await page.locator('#recording-source').getAttribute('href'), await card.getAttribute('href'));
}, { reducedMotion: 'reduce' });

const git = args => execFileSync('git', args, { encoding: 'utf8' }).trim();
const tested = { sha: git(['rev-parse', 'HEAD']), clean: git(['status', '--porcelain']) === '', comparisonBaseline: '79874e4d4fce9a439767708c8ef945974e799fd9' };
await browser.close(); console.log(JSON.stringify({ tested, results }, null, 2));
if (results.some(r => r.status === 'FAIL')) process.exitCode = 1;
