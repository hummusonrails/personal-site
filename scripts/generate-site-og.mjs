// Rebuild the portfolio's default social card from the same event portrait as the homepage.
import sharp from 'sharp';

const portrait = await sharp('public/static/images/ben-event.webp')
  .resize(560, 336)
  .png()
  .toBuffer();

const type = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#f6f8f7"/>
  <g fill="#191d1b">
    <text x="55" y="65" font-family="sans-serif" font-size="27">@hummusonrails</text>
    <text x="48" y="200" font-family="Georgia,serif" font-size="122" letter-spacing="-6">Ben Greenberg<tspan fill="#425d22">.</tspan></text>
    <path d="M54 234H1146" stroke="#191d1b"/>
    <text x="655" y="381" font-family="Georgia,serif" font-size="68">I teach what</text>
    <rect x="655" y="457" width="173" height="7" fill="#d5f64d"/>
    <text x="655" y="457" font-family="Georgia,serif" font-style="italic" font-size="68" fill="#425d22">I build.</text>
    <text x="655" y="523" font-family="sans-serif" font-size="25">Developer, author &amp; speaker</text>
    <text x="655" y="562" font-family="sans-serif" font-size="21">bengreenberg.dev</text>
  </g>
</svg>`);

await sharp(type)
  .composite([{ input: portrait, left: 54, top: 264 }])
  .png({ palette: true, quality: 95 })
  .toFile('public/static/images/twitter-card.png');
