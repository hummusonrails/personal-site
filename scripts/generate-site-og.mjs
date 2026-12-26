// With npm run dev running, use node scripts/generate-site-og.mjs [local URL].
// Photograph the actual opening so the type, crop and lighting stay in sync.
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const site = new URL(process.argv[2] || 'http://localhost:4321');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(site.hostname)) throw Error('Use the local dev server');

const browser = await chromium.launch({
  args: ['--renderer-process-limit=1', '--num-raster-threads=2', '--mute-audio', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 }, colorScheme: 'light', reducedMotion: 'reduce',
  });
  await page.route('**/*', route => new URL(route.request().url()).origin === site.origin
    ? route.continue() : route.abort());
  await page.goto(site.href, { waitUntil: 'load' });
  await page.addStyleTag({ content: `
    .site-nav-links, .opening .journal-actions, .stage-controls, astro-dev-toolbar { display:none!important }
    .home-shell .site-nav { min-height:100px }
    .site-wordmark { font-size:23px }
    .opening { min-height:630px; height:630px; padding-block:56px 0 }
    .opening h1 { font-size:142px }
    .stage-intro { font-size:25px; margin-top:30px }
  ` });
  await page.evaluate(async () => {
    await document.fonts.ready;
    if (!document.fonts.check('142px Anton')) throw Error('Missing poster font');
    await document.querySelector('.stage-speaker img').decode();
    const lights = new Image();
    lights.src = '/static/images/stage-lights.webp';
    await lights.decode();
  });
  sharp.concurrency(2);
  await sharp(await page.screenshot()).png({ palette: true, quality: 98 })
    .toFile('public/static/images/twitter-card.png');
} finally {
  await browser.close();
}
