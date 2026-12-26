// Exercise the native reading path as well as the WebGL scenes. Use the same
// local fixture server and Playwright browsers as journeys.mjs.
import assert from 'node:assert/strict';
import { chromium, webkit, expect } from '@playwright/test';
import { checkFocusAfterClose } from './dialog.mjs';

const base = process.env.BROWSER_BASE_URL || 'http://127.0.0.1:4356';
const phone = process.argv.includes('--webkit');
const browser = await (phone ? webkit : chromium).launch({
  args: phone ? [] : ['--renderer-process-limit=1', '--num-raster-threads=2', '--mute-audio', '--enable-unsafe-swiftshader'],
});
const errors = [];
async function visit({ script = true, webgl = true } = {}) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 },
    reducedMotion: 'reduce', hasTouch: phone, isMobile: phone, javaScriptEnabled: script,
  });
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin !== base) return route.fulfill({ status: 200, body: '' });
    return route.continue();
  });
  await page.addInitScript(noGPU => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async value => { window.copied = value; },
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

async function scenes(page) {
  const modules = new Set();
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith('.wasm')) modules.add(pathname);
  });
  await page.goto(base + '/');
  const show = page.locator('.show');
  await expect(show).toHaveClass(/projecting/);
  // The production CSS bundles can arrive in a different order than in dev.
  const nav = page.locator('.site-nav');
  await expect(nav).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator('.stage-motion')).toHaveAttribute('data-paused', '');
  await expect(page.locator('.workshop')).toHaveAttribute('data-runtime', 'Rust / Wasm');
  assert.deepEqual([...modules], ['/wasm/workshop.wasm'], 'Only the shared runtime should load on arrival');
  await expect(page.locator('#community-title')).toHaveText('Before I was a developer, I was an educator and organizer.');
  if (phone) {
    await page.locator('#site-nav-burger').click();
    await expect(page.locator('.site-nav-links')).toBeVisible();
    await expect(nav).toHaveCSS('background-color', 'rgb(7, 8, 13)');
    await page.locator('.site-nav-link').first().press('Escape');
    await expect(page.locator('.site-nav-links')).toBeHidden();
    await expect(nav).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  }
  const watch = page.locator('.stage-watch');
  await watch.focus();
  await page.keyboard.press('Enter');
  const frame = page.locator('.cinema-frame iframe');
  await expect(frame).toBeVisible();
  const start = new URL(await watch.getAttribute('href')).searchParams.get('t');
  const player = new URL(await frame.getAttribute('src'));
  assert.ok(player.pathname.endsWith(await watch.getAttribute('data-youtube-id')));
  if (start) assert.equal(player.searchParams.get('start'), start.replace(/s$/, ''));
  await page.keyboard.press('Escape');
  await expect(frame).toHaveCount(0);
  await expect(watch).toBeFocused();
  console.log('PASS motion preference, navigation, video time and focus return');

  await page.locator('.stage-scroll').click();
  await expect(page.locator('.orbit')).toBeInViewport();
  await expect(page.locator('.orbit')).toHaveCSS('opacity', '1');
  const city = page.locator('.route-index li:visible h2');
  const firstCity = await city.textContent();
  const next = page.getByRole('button', { name: 'Next city' });
  const cities = new Set();
  for (let i = 0; i < await page.locator('.city').count(); i++) {
    const name = await city.textContent();
    await expect(page.locator('.city.current')).toHaveAttribute('title', name);
    cities.add(name);
    await next.click();
  }
  assert.equal(cities.size, await page.locator('.city').count());
  await expect(city).toHaveText(firstCity);
  await next.press('ArrowRight');
  await expect(city).not.toHaveText(firstCity);
  await next.press('ArrowLeft');
  await expect(city).toHaveText(firstCity);
  await expect.poll(() => page.locator('.flight-lines path').evaluateAll(paths => paths.some(p => p.getAttribute('d')?.length > 6))).toBe(true);

  const talk = page.locator('.route-index li:visible a:visible');
  await talk.press('ArrowRight');
  await expect(city).not.toHaveText(firstCity);
  await expect(talk).toBeFocused();
  await talk.press('ArrowLeft');
  await expect(city).toHaveText(firstCity);
  await expect(talk).toBeFocused();

  const allCities = page.getByRole('button', { name: `All ${cities.size} cities` });
  const picker = page.getByRole('dialog', { name: 'Where I’ve spoken' });
  assert.ok(cities.size >= 26);
  await allCities.press('Enter');
  await expect(picker).toBeVisible();
  await expect(picker.locator('[aria-current]')).toContainText(firstCity);
  const names = await picker.locator('[data-stop]').evaluateAll(buttons => buttons.map(b => b.firstChild.textContent.trim()));
  assert.deepEqual(names, [...cities].sort((a, b) => a.localeCompare(b, 'en')));
  await page.keyboard.press('b');
  await expect(picker.getByRole('button', { name: /^Barcelona/ })).toBeFocused();
  await page.keyboard.press('b');
  await expect(picker.getByRole('button', { name: /^Bengaluru/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(allCities).toBeFocused();
  const jump = async name => {
    await allCities.click();
    await picker.getByRole('button', { name: new RegExp('^' + name) }).click();
    await expect(city).toHaveText(name);
    await expect(allCities).toBeFocused();
    await expect(talk).toHaveAttribute('href', /^https:/);
  };
  await jump('Wisconsin Dells');
  await expect(page.locator('.next-talk')).toBeHidden();
  await jump('Bengaluru');
  await expect(talk).toHaveAttribute('href', /luma\.com/);
  await jump('Athens');
  await checkFocusAfterClose(page, '.all-cities', '#city-picker', '.next-talk');
  const firstLink = await talk.getAttribute('href');
  const more = page.getByRole('button', { name: /Next talk in Athens/ });
  await more.press('Enter');
  await expect(talk).not.toHaveAttribute('href', firstLink);
  await expect(more).toBeFocused();
  await more.press('Enter');
  await expect(talk).toHaveAttribute('href', firstLink);
  await talk.press('Enter');
  await expect(frame).toBeVisible();
  assert.equal(new URL(await frame.getAttribute('src')).searchParams.get('start'), '8151');
  await page.keyboard.press('Escape');
  await expect(talk).toBeFocused();
  await jump('Minneapolis');
  await talk.press('Enter');
  await expect(frame).toBeVisible();
  assert.equal(new URL(await frame.getAttribute('src')).searchParams.get('start'), '3484');
  await page.keyboard.press('Escape');
  await jump('Las Vegas');
  await expect(talk).toContainText('x402 Payments with Ruby');
  await jump(firstCity);

  // Activate a specific projected marker, then spin the globe by hand.
  const marker = page.locator('.city[title="Nairobi"]');
  await expect(marker).toHaveCSS('opacity', '1');
  const dot = await marker.boundingBox();
  const pointer = phone ? page.touchscreen : page.mouse;
  if (phone) await pointer.tap(dot.x + dot.width / 2, dot.y + dot.height / 2);
  else await pointer.click(dot.x + dot.width / 2, dot.y + dot.height / 2);
  await expect(city).toHaveText('Nairobi');
  const globe = await page.locator('.orbit').boundingBox();
  await page.mouse.move(globe.x + globe.width * .7, globe.y + globe.height / 2);
  await page.mouse.down();
  await page.mouse.move(globe.x + globe.width * .47, globe.y + globe.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(city).not.toHaveText('Nairobi');
  await jump(firstCity);
  const appearanceCount = await page.locator('.route-talk a').count();
  assert.ok(appearanceCount > cities.size);
  console.log('PASS city list, repeat appearances, focus return and playback');

  const caption = page.locator('.gallery figcaption p');
  const photo = await caption.textContent();
  const forward = page.getByRole('button', { name: 'Next photo' });
  await forward.click();
  const photos = page.locator('.gallery-strip img');
  await expect.poll(() => photos.evaluateAll(images =>
    images.length > 0 && images.every(img => img.complete && img.naturalWidth > 0)
  )).toBe(true);
  await expect(caption).not.toHaveText(photo);
  await forward.press('ArrowLeft');
  await expect(caption).toHaveText(photo);
  await expect(page.locator('.gallery-print[aria-hidden=false]')).toHaveCount(1);
  const strip = page.locator('.gallery-strip');
  await strip.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const { x, y, width, height } = await strip.boundingBox();
  await page.mouse.move(x + width * .65, y + height * .45);
  await page.mouse.down();
  await page.mouse.move(x + width * .31, y + height * .45, { steps: 6 });
  await page.mouse.up();
  await expect(caption).not.toHaveText(photo);
  console.log('PASS globe and gallery navigation, routes, drag and arrow keys');
  return appearanceCount;
}

async function paintLights(page, curved) {
  const wall = page.locator('.stage-wall');
  await expect(wall).toBeVisible();
  if (phone) {
    await page.locator('#site-nav-burger').click();
    await page.locator('.site-nav-link').first().press('Escape');
    await expect(page.locator('.wall-tools')).toBeVisible();
  }
  await page.locator('.wall-clear').click();
  const box = await wall.boundingBox();
  const x = 20.5 / 40;
  // Near the top a flat hit test would hit the wrong row on the curved wall.
  const v = .5 / 24;
  const y = curved ? (v - .5) * (.9 + .35 * (x - .5) ** 2) + .22 * (x - .5) ** 2 + .475 : v;
  const position = { x: box.width * x, y: box.height * y };
  if (phone) await wall.tap({ position });
  else await wall.click({ position });
  const cells = page.locator('.life-board');
  const row = () => cells.evaluate(board => {
    const ctx = board.getContext('2d');
    return [20, 21].map(i => ctx.getImageData(i * 20 + 10, 10, 1, 1).data[0]);
  });
  assert.deepEqual(await row(), [255, 72]);
  await wall.press('ArrowRight');
  await wall.press('Space');
  assert.deepEqual(await row(), [255, 255]);
  await expect(page.locator('.life-status')).toContainText('Column 22, row 1, alive');
  await page.locator('.wall-play').click();
  await expect(page.locator('.wall-play')).toHaveText('Pause');
  const start = { x: box.x + box.width * .4, y: box.y + box.height * .46 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + box.width * .2, start.y, { steps: 2 });
  await page.mouse.up();
  await expect(page.locator('.wall-play')).toHaveText('Play');
  const painted = await cells.evaluate(board => {
    const ctx = board.getContext('2d');
    return Array.from({ length: 7 }, (_, i) => ctx.getImageData((17 + i) * 20 + 10, 230, 1, 1).data[0]);
  });
  assert.ok(painted.every(lamp => lamp === 255), 'the line crosses each skipped cell');
}

async function lights(page) {
  await page.locator('[data-action=clear]').click();
  const cells = page.locator('.life-board');
  for (const key of ['Space', 'ArrowLeft', 'Space', 'ArrowLeft', 'Space']) await cells.press(key);
  await page.locator('.life-rules summary').click();
  await page.locator('.life-rules textarea').fill('!alive && neighbors === 2');
  await page.locator('.life-rules button').click();
  await expect(page.locator('.life-rules summary span')).toHaveText('B2/S');
  await page.locator('.life-rules summary').click();
  const light = page.locator('.light-stage');
  await light.click();
  await expect(page.locator('.opening')).toHaveClass(/on-stage/);
  await expect(page.locator('.wall-play')).toBeInViewport();
  await page.locator('.wall-step').click();
  await expect(page.locator('.wall-tools span')).toHaveText('1');
  await expect(page.locator('.life-count span')).toHaveText('1');
  await page.locator('.wall-share').click();
  await expect(page.locator('.wall-share')).toHaveText('Copied');
  const link = await page.evaluate(() => window.copied);
  assert.match(new URL(link).hash, /^#lights=[\w-]{163}$/);
  await page.keyboard.press('Escape');
  await expect(light).toBeFocused();
  await expect(light).toBeInViewport();
  await expect(page.locator('.wall-tools')).toBeHidden();
  const image = await cells.evaluate(canvas => canvas.toDataURL());
  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.locator('.wall-tools')).toBeVisible();
  await expect(page.locator('.wall-tools span')).toHaveText('0');
  await expect(page.locator('.life-rules summary span')).toHaveText('B2/S');
  assert.ok(image === await cells.evaluate(canvas => canvas.toDataURL()), 'shared board matches what the visitor drew');
  await page.locator('.wall-play').click();
  await expect(page.locator('.wall-tools span')).not.toHaveText('0');
  await page.locator('.wall-play').click();
  await paintLights(page, true);
  await page.locator('.wall-back').click();
  await expect(light).toBeInViewport();
  assert.equal(new URL(page.url()).hash, '#life');
  console.log('PASS custom rule, painting on the curved wall, sharing, playback and return to editor');
  return link;
}

try {
  const page = await visit();
  const appearanceCount = await scenes(page);
  const link = await lights(page);
  await page.goto(base + '/projects#life');
  await page.locator('.light-stage').click();
  await expect(page.locator('.wall-tools')).toBeVisible();
  await page.goto('about:blank');
  await page.goto(base + '/#ruby');
  await expect(page.locator('[data-description=ruby] h2')).toBeInViewport();
  await expect(page.locator('[data-example=ruby]')).toHaveAttribute('aria-current', 'true');
  await page.close();
  console.log('PASS standalone projection link and cold fragment navigation');

  const fallback = await visit({ webgl: false });
  await fallback.goto(link);
  await expect(fallback.locator('.stage-wall')).toBeVisible();
  await expect(fallback.locator('.show')).not.toHaveClass(/projecting/);
  await paintLights(fallback, false);
  await fallback.locator('.wall-back').click();
  await expect(fallback.locator('.land-mask')).toBeVisible();
  await fallback.getByRole('button', { name: 'Next city' }).click();
  await expect(fallback.locator('.route-index li:visible')).toHaveCount(1);
  await fallback.close();
  const staticPage = await visit({ script: false });
  await staticPage.goto(base + '/');
  await expect(staticPage.locator('.stage-watch')).toHaveAttribute('href', /^https:/);
  await expect(staticPage.locator('.life-preview')).toBeVisible();
  await expect(staticPage.locator('.light-stage')).toBeHidden();
  await expect(staticPage.locator('.route-index li:visible')).toHaveCount(await staticPage.locator('.city').count());
  await expect(staticPage.locator('[data-example=fleet]')).toHaveAttribute('href', /github\.com.*confidential-battleship/);
  assert.ok(await staticPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await expect(staticPage.locator('.route-talk a:visible')).toHaveCount(appearanceCount);
  await staticPage.close();

  const about = await visit();
  await about.goto(base + '/about');
  const bio = about.locator('.bio-copy p:visible');
  await expect(bio).toHaveCount(4);
  await expect(bio.nth(1)).toContainText('full-stack developer');
  await expect(bio.nth(1)).toContainText('New York');
  await expect(bio.nth(1)).toContainText('developer experience engineering');
  await expect(bio.nth(2)).toContainText('Station');
  await expect(about.locator('.bio-copy .extended:visible')).toHaveCount(0);
  await about.getByText('One sentence', { exact: true }).click();
  await expect(bio).toHaveCount(1);
  await about.getByText('Long version', { exact: true }).click();
  await expect(about.locator('.bio-copy a[href*="vonage-ruby-sdk"]')).toBeVisible();
  await expect(about.locator('.bio-copy .extended:visible')).toContainText(['Conversations API', 'Lead Developer Relations Engineer', 'coding bootcamp in 2017']);
  await expect(about.locator('.bio-copy')).not.toContainText('under my belt');
  await about.close();
  assert.deepEqual(errors, []);
  console.log('PASS blocked GPU, no JavaScript, working links and no errors');
} finally {
  await browser.close();
}
