// Run with the visitor fixture server. For a production bundle check, set
// WORKSHOP_ORIGIN to a local static server for .vercel/output/static.
import assert from 'node:assert/strict';
import { chromium, webkit, expect } from '@playwright/test';

const built = process.env.WORKSHOP_ORIGIN;
const base = built || process.env.BROWSER_BASE_URL || 'http://127.0.0.1:4356';
const path = '/projects' + (built ? '/' : '');
const phone = process.argv.includes('--webkit');
const browser = await (phone ? webkit : chromium).launch({
  args: phone ? [] : ['--renderer-process-limit=1', '--num-raster-threads=2', '--mute-audio', '--enable-unsafe-swiftshader'],
});
const options = {
  viewport: phone ? { width: 375, height: 812 } : { width: 1366, height: 800 },
  isMobile: phone, hasTouch: phone, reducedMotion: 'reduce',
};
const unloaded = [];
const errors = [];
const makePage = async (wasm = true) => {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.fulfill({ status: 204, body: '' });
    if (!wasm && url.pathname.endsWith('.wasm')) return route.abort();
    if (url.pathname.includes('.worker')) unloaded.push(url.pathname);
    return route.continue();
  });
  return page;
};

async function examples(page) {
  const choose = async id => {
    await page.locator('[data-example="' + id + '"]').click();
    await expect(page.locator('[data-panel]:visible')).toHaveAttribute('data-panel', id);
    await expect(page.locator('.lab-index [aria-current]')).toHaveAttribute('data-example', id);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id + ' page width');
    return page.locator('[data-panel="' + id + '"]');
  };

  await page.goto(base + path + '#life');
  await expect(page.locator('.workshop')).toHaveAttribute('data-runtime', 'Rust / Wasm');
  await expect(page.locator('.life-count span')).toHaveText('0');
  assert.deepEqual(unloaded, [], 'Do not fetch SEAL or QuickJS with Life');
  await page.locator('[data-action=clear]').click();
  await page.locator('.life-board').focus();
  for (const key of ['Space', 'ArrowLeft', 'Space', 'ArrowLeft', 'Space']) await page.keyboard.press(key);
  await expect(page.locator('.life-status')).toHaveText(/alive/);
  await page.locator('[data-action=step]').click();
  await expect(page.locator('.life-count span')).toHaveText('1');
  await expect(page.locator('.life-status')).toHaveText(/dead/);
  const rules = page.locator('.life-rules');
  await rules.locator('summary').click();
  await rules.locator('textarea').fill('neighbors === 2 && !alive');
  await rules.locator('button').click();
  await expect(rules.locator('summary span')).toHaveText('B2/S');
  await rules.locator('textarea').fill('17');
  await rules.locator('button').click();
  await expect(rules.locator('[role=status]')).toHaveText(/true or false/);
  await expect(rules.locator('summary span')).toHaveText('B2/S');
  await rules.locator('summary').click();
  console.log('PASS Life painting, reduced motion, programming and invalid rule recovery');

  const code = await choose('algorithms');
  const editor = code.locator('textarea');
  const status = code.locator('[role=status]');
  const run = async (source, result) => {
    if (source) await editor.fill(source);
    await code.locator('.run').click();
    await expect(status).toHaveText(result);
    await expect(code.locator('.run')).toBeEnabled();
  };
  await run((await editor.inputValue()).replace(' > ', ' < '), 'Returned [9,8,7,6,5,4,3,2,1]');
  await code.locator('input').press('Home');
  await expect(code.locator('.plot')).toHaveAttribute('aria-label', /^Frame 1 of/);
  await run('return typeof fetch + "/" + typeof window', 'Returned "undefined/undefined"');
  await run('while (true) {}', /interrupt|time limit/i);
  await run('return 42;', 'Returned 42');
  await code.locator('[data-reset]').click();
  await run('', 'Returned [1,2,3,4,5,6,7,8,9]');
  for (const [label, expected] of [['Binary search', '2'], ['Pangram', 'true'], ['Palindrome', 'true']]) {
    await code.locator('select').selectOption({ label });
    await run('', 'Returned ' + expected);
  }
  console.log('PASS QuickJS edits, replay, isolation, timeout, recovery and four programs');

  const fleet = await choose('fleet');
  await expect(fleet.locator('[role=status]')).toHaveText('Choose your first shot.', { timeout: 15000 });
  const cells = fleet.locator('.fleet-grid button');
  await cells.first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(cells.nth(7)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cells.nth(7)).toHaveAttribute('data-result', /hit|miss/);
  for (let i = 0; i < 64; i++) {
    const cell = cells.nth(i);
    if (await cell.getAttribute('data-result') || await cell.getAttribute('data-cleared') !== null) continue;
    if (phone) await cell.tap();
    else await cell.click();
    await expect(cell).toHaveAttribute('data-result', /hit|miss/);
  }
  await expect(fleet.locator('[role=status]')).toHaveText(/All four ships sunk/);
  await expect(fleet.locator('[data-result=hit]')).toHaveCount(12);
  await fleet.locator('.fleet-restart').click();
  await expect(fleet.locator('[role=status]')).toHaveText('Choose your first shot.');
  await expect(fleet.locator('[data-result]')).toHaveCount(0);
  console.log('PASS fleet events, keyboard, all four ships and fresh encryption');

  const ruby = await choose('ruby');
  const mic = ruby.locator('textarea');
  const result = ruby.locator('[role=status]');
  const runRuby = async expected => {
    await ruby.locator('.run').click();
    await expect(result).toHaveText(expected);
  };
  await runRuby('One question answered in 9 moves.');
  await ruby.locator('select').selectOption({ label: 'Full room' });
  await runRuby(/left the room/);
  await mic.fill('while true; end');
  await runRuby(/time limit/i);
  await mic.fill('def move(');
  await runRuby(/SyntaxError/);
  await ruby.locator('[data-solve]').click();
  await runRuby('All 4 questions answered in 31 moves.');
  await ruby.locator('[data-solve]').click();
  await expect(mic).toHaveValue('def move(');
  await ruby.locator('[data-reset]').click();
  await expect(mic).toHaveValue(/^def move\(x/);
  console.log('PASS Ruby editing, solving, timeout and recovery');

  const badge = await choose('badge');
  const attend = badge.locator('.run');
  const name = badge.locator('input');
  const guest = badge.locator('[role=status]');
  await expect(guest).toContainText('Rust + Go');
  await name.fill('Ada');
  await attend.click();
  await expect(guest).toContainText('Hello, Ada. Visit 1');
  await name.fill('טובה');
  await name.press('Enter');
  await expect(guest).toContainText('טובה. Visit 1');
  await name.fill('Ada');
  await attend.click();
  await expect(guest).toContainText('Welcome back, Ada. Visit 2');
  const swing = badge.locator('.swing');
  const box = await swing.boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 48, cy, { steps: 4 });
  const tilt = () => swing.evaluate(el => parseFloat(el.style.getPropertyValue('--turn')));
  assert.ok(await tilt() < 0);
  await page.mouse.up();
  await expect.poll(tilt).toBe(0);
  const saving = page.waitForEvent('download');
  await badge.locator('[data-save]').click();
  const download = await saving;
  assert.equal(download.suggestedFilename(), 'workshop-badge.png');
  assert.equal(await download.failure(), null);
  await badge.locator('[data-reset]').click();
  await expect(guest).toHaveText('List cleared.');
  await expect(badge.locator('[data-save]')).toBeDisabled();
  console.log('PASS linked Rust and Go, repeat visits, drag, download and clearing');

  const search = await choose('vectors');
  await expect(search.locator('.matches a').first()).toHaveAttribute('href', /^\/blog\//);
  await search.locator('input').fill('Ruby');
  await expect(search.locator('.matches a').first()).toHaveText(/Ruby/i);
  await search.locator('input').fill('Torah liability');
  await expect(search.locator('.matches a').first()).toHaveText(/Torah/i);
  await search.locator('input').fill('xxxxnomatch0000');
  await expect(search.locator('.matches a')).toHaveCount(0);

  const text = await choose('pitgama');
  await expect(text.locator('.couplet')).toContainText('Birth');
  await text.locator('button').first().click();
  await expect(text.locator('.couplet')).toContainText('שלום');
  await text.locator('select').selectOption('near');
  await expect(text.locator('output')).toHaveText('1 / 14');
  await expect(text.locator('.rays .selected')).toHaveCount(2);

  const game = await choose('dilemma');
  await game.locator('select').selectOption('cooperate');
  for (let i = 0; i < 5; i++) await game.locator('[data-move="1"]').click();
  await expect(game.locator('[role=status]')).toHaveText('You win. Final score 7.5 to 2.5.');
  await game.locator('[data-reset]').click();
  await expect(game.locator('dd')).toHaveText(['0', '0']);

  const probability = await choose('bayes');
  await expect(probability.locator('strong')).toHaveText('33.1%');
  await probability.locator('#chance-2').press('End');
  await expect(probability.locator('strong')).toHaveText('4.7%');

  const miles = await choose('miles');
  await miles.locator('.run').click();
  await expect(miles.locator('output')).toHaveText('4,817 miles');
  await expect(miles.locator('li')).toContainText('Amsterdam to Denver');
  await miles.locator('select').selectOption({ label: 'Bengaluru' });
  await expect(miles.locator('.planned')).toHaveAttribute('d', /M.+M/);
  await miles.locator('.run').click();
  await expect(miles.locator('li').first()).toContainText('Denver to Bengaluru');
  await miles.locator('select').selectOption({ label: 'Wisconsin Dells' });
  await expect(miles.locator('[role=status]')).toContainText('Bengaluru to Wisconsin Dells');
  await miles.locator('[data-reset]').click();
  await expect(miles.locator('li')).toHaveCount(0);

  const prose = await choose('readability');
  await prose.locator('textarea').fill('This is short. It is clear.');
  await expect(prose.locator('[role=status]')).toHaveText('6 words in 2 sentences');
  await prose.locator('textarea').fill('');
  await expect(prose.locator('dd')).toHaveText(['', '']);

  const payment = await choose('x402');
  await payment.locator('input').press('Home');
  await payment.locator('[data-send]').click();
  await expect(payment.locator('[data-send]')).toBeDisabled();
  await expect(payment.locator('ol')).toContainText('402 Payment Required');
  await payment.locator('input').press('End');
  await payment.locator('[data-send]').click();
  await expect(payment.locator('ol')).toContainText('200 OK');
  await expect(payment.locator('[role=status]')).toContainText('7 credits');
  await page.goBack();
  await expect(prose).toBeVisible();
  console.log('PASS seven more local examples and back navigation');

  for (const source of await page.locator('[data-source]').all()) {
    const id = await source.getAttribute('data-source');
    await choose(id);
    await source.click();
    const dialog = page.locator('dialog.code-view');
    await expect(dialog).toBeVisible();
    const blocks = dialog.locator('pre');
    await blocks.first().waitFor();
    for (const block of await blocks.all()) assert.ok((await block.textContent()).trim().length > 40, id);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
  console.log('PASS source viewers and Escape');
}

try {
  const page = await makePage();
  await examples(page);
  await page.close();
  const fallback = await makePage(false);
  await fallback.goto(base + path + '#life');
  await expect(fallback.locator('.workshop')).toHaveAttribute('data-runtime', 'JavaScript');
  await fallback.locator('[data-action=step]').click();
  await expect(fallback.locator('.life-count span')).toHaveText('1');
  await fallback.locator('[data-example=fleet]').click();
  await expect(fallback.locator('.fleet-restart')).toHaveText('Retry');
  await fallback.locator('[data-example=ruby]').click();
  await fallback.locator('[data-panel=ruby] .run').click();
  await expect(fallback.locator('[data-panel=ruby] [role=status]')).toHaveText(/WebAssembly/);
  await fallback.locator('[data-example=badge]').click();
  await fallback.locator('[data-panel=badge] .run').click();
  await expect(fallback.locator('[data-panel=badge] [role=status]')).toContainText('JavaScript fallback');
  await fallback.locator('[data-example=pitgama]').click();
  await expect(fallback.locator('.couplet')).toContainText('Birth');
  await fallback.close();
  assert.deepEqual(errors, []);
  console.log('PASS WebAssembly unavailable and no page errors');
} finally {
  await browser.close();
}
