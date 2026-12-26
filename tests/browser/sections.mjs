// Uses the same local fixture server as journeys.mjs. Test both pointer and
// keyboard navigation. External requests (including players) stay local.
import assert from 'node:assert/strict';
import { chromium, webkit, expect } from '@playwright/test';
import { checkFocusAfterClose } from './dialog.mjs';

const base = process.env.BROWSER_BASE_URL || 'http://127.0.0.1:4356';
const phone = process.argv.includes('--webkit');
const browser = await (phone ? webkit : chromium).launch({
  args: phone ? [] : ['--renderer-process-limit=1', '--num-raster-threads=2', '--mute-audio', '--enable-unsafe-swiftshader'],
});
const errors = [];
const sections = ['/talks', '/blog', '/projects', '/book', '/about', '/media'];

async function visit({ script = true, webgl = true, reduced = true } = {}) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 },
    hasTouch: phone, isMobile: phone, javaScriptEnabled: script,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(14000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.fulfill({ status: 200, body: '' });
    if (!webgl && url.pathname.endsWith('.wasm')) return route.abort();
    return route.continue();
  });
  await page.addInitScript(noGPU => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async text => { window.copied = text; },
    } });
    if (noGPU) {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        return type === 'webgl2' ? null : get.call(this, type, options);
      };
    }
  }, !webgl);
  return page;
}

async function go(page, path) {
  const result = await page.goto(base + path);
  assert.equal(result.status(), 200, path);
  await expect(page.locator('main h1')).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path + ' viewport');
}

async function drag(page, selector, direction = 1) {
  const item = page.locator(selector);
  await item.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await item.boundingBox();
  const middle = x + width / 2;
  const distance = direction * Math.min(85, width / 4);
  await page.mouse.move(middle + distance, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(middle - distance, y + height / 2, { steps: 8 });
  await page.mouse.up();
}

try {
  const page = await visit();
  const gpu = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  const scene = async path => {
    await go(page, path);
    await expect(page.locator('.stage-motion')).toHaveAccessibleName('Enable motion');
    if (gpu && path !== '/about') await expect(page.locator('.scene canvas[data-render="webgl"]')).toBeVisible();
  };
  await scene('/talks');
  const rows = page.locator('.talk-card');
  const source = page.getByRole('link', { name: 'Watch on YouTube' });
  await expect(source).toHaveAttribute('href', await page.locator('.auditorium-play').getAttribute('href'));
  await expect(source).not.toHaveAttribute('data-youtube-id');
  assert.ok(await rows.count() >= 50);
  await expect(page.locator('.talk-card:visible')).toHaveCount(7);
  await page.locator('#more').click();
  await expect(page.locator('.talk-card:visible')).toHaveCount(await rows.count());
  const filter = page.locator('#talk-filter');
  await filter.fill('no-such-conference');
  await expect(page.locator('#result-count')).toHaveText(/No matches/);
  await expect(page.locator('.theater-container')).toBeHidden();
  await filter.fill('ATHENS');
  await expect(page.locator('#current-talk-details')).toContainText('CityJS');
  await expect(page.locator('.talk-card:visible').first()).toContainText('Athens');
  await page.check('#watch-only');
  await expect(page.locator('.talk-card:not([data-youtube-id]):visible')).toHaveCount(0);
  const poster = page.locator('#play-recording');
  const id = await page.locator('.talk-card:visible').first().getAttribute('data-youtube-id');
  await expect(poster).toHaveAttribute('data-youtube-id', id);
  const athensLink = await poster.getAttribute('href');
  await expect(source).toHaveAttribute('href', athensLink);
  await expect(page.locator('iframe')).toHaveCount(0);
  await poster.click();
  await expect(page.locator('#video-player')).toHaveAttribute('src', new RegExp('/embed/' + id));
  await filter.fill('');
  await expect(page.locator('#video-player')).toHaveAttribute('src', new RegExp('/embed/' + id));
  await expect(source).toHaveAttribute('href', athensLink);
  console.log('PASS speaking archive, matching poster, explicit playback and direct link');

  await scene('/blog');
  const visibleStory = page.locator('[data-essay][aria-hidden="false"] h2 a');
  const first = await visibleStory.getAttribute('href');
  await visibleStory.focus();
  await page.keyboard.press('ArrowRight');
  await expect(visibleStory).toBeFocused();
  const second = await visibleStory.getAttribute('href');
  assert.notEqual(first, second);
  await expect(page.locator('.editions')).toHaveAttribute('href', new URL(second, base).href);
  await drag(page, '.editions', -1);
  await expect(visibleStory).toHaveAttribute('href', first);
  const query = page.locator('#article-search input');
  await query.fill('ruby');
  await expect(page.locator('#matches a').first()).toBeVisible();
  await expect(page.locator('#article-list')).toBeHidden();
  await query.fill('noentryzzzx');
  await expect(page.locator('#article-search [role="status"]')).toContainText('No matches');
  await query.fill('');
  await expect(page.locator('#article-list')).toBeVisible();
  await expect(page.locator('nav[aria-label="Article pages"] a[rel="next"]')).toBeVisible();
  await visibleStory.click();
  await expect(page.locator('article h1')).toBeVisible();
  assert.equal(new URL(page.url()).pathname, first);
  console.log('PASS article leaves, keyboard focus, drag, search, pagination and reading');

  await scene('/projects');
  await expect(page.locator('.lab-index [aria-current]')).toHaveAttribute('data-example', 'fleet');
  await expect(page.locator('#workshop')).toHaveAttribute('data-runtime', 'Rust / Wasm');
  if (phone) {
    const next = page.locator('[data-shift="1"]');
    await next.tap();
    await expect(page.locator('[data-shift="-1"]')).toBeEnabled();
  }
  await page.locator('[data-example="vectors"]').click();
  await expect(page.locator('[data-panel="vectors"]')).toBeVisible();
  assert.equal(new URL(page.url()).hash, '#vectors');
  await expect(page.locator('#materials li a').first()).toHaveAttribute('href', /^https:\/\/github\.com\//);
  console.log('PASS workshop navigation, direct links and materials');

  await scene('/book');
  const reader = page.locator('.reader');
  const cover = page.locator('.open-book');
  if (phone) await cover.tap();
  else await cover.press('Enter');
  await expect(reader).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(reader.locator('.part-number')).toHaveText('Part 2 of 3');
  await drag(page, '.binding');
  await expect(reader.locator('.part-number')).toHaveText('Part 3 of 3');
  await page.keyboard.press('Escape');
  await expect(reader).toBeHidden();
  await expect(page.locator('.example')).toHaveAttribute('data-runtime', 'Rust / Wasm');
  const slider = page.locator('#intent');
  await slider.press('Home');
  await expect(page.locator('.nearest')).toHaveText(/^Hotel /);
  await slider.evaluate(input => { input.value = '42'; input.dispatchEvent(new Event('input')); });
  await expect(page.locator('.nearest')).toHaveText(/^Bed & breakfast /);
  await slider.press('End');
  await expect(page.locator('.nearest')).toHaveText(/^Restaurant /);
  console.log('PASS book preview, page turns and three cosine similarity results');

  await scene('/about');
  const versions = page.locator('.bio-length label');
  await versions.first().click();
  await expect(page.locator('.bio-copy p:visible')).toHaveCount(1);
  await versions.last().click();
  await expect(page.locator('.bio-copy')).toContainText('full-stack developer');
  await expect(page.locator('.bio-copy')).toContainText('developer experience engineering');
  await page.locator('.biography').evaluate(root => scrollTo(0, root.offsetHeight - innerHeight));
  await expect(page.locator('.frame.current')).toHaveAttribute('data-print', 'community');
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page.locator('.frame.current')).toHaveAttribute('data-print', 'event');
  console.log('PASS biography lengths and scroll-linked photography');

  await scene('/media');
  const film = page.locator('.film');
  const photos = page.locator('.mk-photo');
  await expect(photos).toHaveCount(7);
  const original = async index => new URL(await photos.nth(index).getAttribute('href'), base).href;
  if (gpu && !phone) {
    // The right edge of the wide strip shows the third photo, past the headshot.
    const { width, height } = await film.boundingBox();
    await film.click({ position: { x: width * .88, y: height * .5 } });
    await expect(page.locator('.download')).toHaveAttribute('href', await original(2));
    await film.press('ArrowLeft');
    await film.press('ArrowLeft');
    await expect(page.locator('.download')).toHaveAttribute('href', await original(0));
  }
  await drag(page, '.film');
  await expect(page.locator('.enlarger')).toBeHidden();
  await expect(page.locator('.download')).toHaveAttribute('href', await original(1));
  if (phone) await film.tap();
  else await film.press('Enter');
  await expect(page.locator('.enlarger')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.enlarger a[download]')).toHaveAttribute('href', await original(2));
  await page.keyboard.press('Escape');
  await expect(page.locator('.enlarger')).toBeHidden();
  await expect(film).toBeFocused();
  await expect(page.locator('.download')).toHaveAttribute('href', await original(2));
  await checkFocusAfterClose(page, '.film', '.enlarger', '.download');
  await page.locator('.mk-copy').first().click();
  assert.equal(await page.evaluate(() => window.copied), await page.locator('.mk-bio .tile-body').first().textContent());
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error('denied'); }; });
  await page.locator('.mk-copy').last().click();
  assert.equal(await page.evaluate(() => getSelection().toString()), await page.locator('.mk-bio .tile-body').last().textContent());
  console.log('PASS photo strip, viewer, original links, copy bio and manual selection');
  await page.close();

  const moving = await visit({ reduced: false });
  await go(moving, '/blog');
  await moving.getByRole('button', { name: 'Next article' }).click();
  await expect(moving.locator('[data-essay][aria-hidden=false] h2 a')).toHaveAttribute('href', second);
  await moving.getByRole('button', { name: 'Pause motion' }).click();
  await go(moving, '/book');
  await expect(moving.locator('.stage-motion')).toHaveAccessibleName('Enable motion');
  await moving.locator('.stage-motion').click();
  await expect(moving.locator('.stage-motion')).toHaveAccessibleName('Pause motion');
  await moving.locator('.open-book').click();
  await expect(moving.locator('.leaf')).toBeHidden();
  await moving.locator('.close-book').click();
  await moving.close();
  console.log('PASS animated page turn and remembered pause across pages');

  const flat = await visit({ webgl: false });
  await go(flat, '/blog');
  await flat.locator('[data-step="1"]').click();
  await expect(flat.locator('.editions .proof strong')).toBeVisible();
  assert.equal(await flat.locator('.editions .proof strong').textContent(),
    await flat.locator('[data-essay][aria-hidden=false] h2 a').textContent());
  await go(flat, '/media');
  await flat.locator('.darkroom [data-step="1"]').click();
  await expect(flat.locator('.film .proof')).toBeVisible();
  await expect(flat.locator('.film .proof')).toHaveAttribute('alt', /outdoor/);
  await go(flat, '/book');
  await flat.locator('#intent').press('End');
  await expect(flat.locator('.nearest')).toHaveText(/^Restaurant /);
  await flat.close();

  const plain = await visit({ script: false });
  for (const path of sections) {
    await go(plain, path);
    await expect(plain.locator('.stage-motion')).toBeHidden();
    const link = ({
      '/talks': '#play-recording',
      '/blog': '.latest h2 a:visible',
      '/projects': '#materials li a',
      '/book': '.open-book[href="#contents"]',
      '/about': '.story a[href="/media"]',
      '/media': 'a[href$=".zip"]',
    })[path];
    await expect(plain.locator(link).first()).toBeVisible();
  }
  await plain.close();
  assert.deepEqual(errors, []);
  console.log('PASS WebGL and Wasm fallbacks, script-free reading and links on all six pages');
} finally {
  await browser.close();
}
