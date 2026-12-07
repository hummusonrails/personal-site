// The cup shop's public pages at /cups.
import { html, raw, shekel, asset, SHOP, type Html } from './html';
import { SITE_METADATA } from '../../consts.js';
import { config, colorOf, type Errors, type Values } from './orders';
import { ref, type Row } from './db';

const { standard, custom } = config.options;
const half = (price: number) => Math.round((price * config.deposit_percent) / 100);
const list = (items: string[]) => new Intl.ListFormat('en-US', { type: 'disjunction', style: 'short' }).format(items);
const methods = list(config.balance_methods.map((m) => (m === 'Cash' ? 'cash' : m)));
const depositBy = list(config.deposit_methods);

const SITE_NAME = 'Netilat yadayim cups';
const SHARE = { src: '/share/og.jpg', width: 1200, height: 630,
  alt: 'Three black netilat yadayim cups on a dark glossy surface: one with white letters reading על נטילת ידיים, one with a pasuk in gold, one with black letters' };
const abs = (path: string) => SITE_METADATA.siteUrl + path;
const ldJson = (data: unknown) => raw(`<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`);
export const mediaUrl = (file: string) => `${SHOP}/media/${file}`;

type Seo = { path?: string; description?: string; type?: string; price?: number; ld?: unknown };

/**
 * Head tags for search, link previews and answer engines. Pages with a `path` are indexable and canonical at it;
 * pages without one (order status, not found) are kept out of search.
 */
function seoHead(title: string, { path, description, type = 'website', price, ld }: Seo = {}) {
  if (!path) return html`<meta name="robots" content="noindex, nofollow">`;
  const url = abs(path);
  const image = abs(asset(SHARE.src));
  return html`<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="en_US">
<meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${SHARE.width}">
<meta property="og:image:height" content="${SHARE.height}">
<meta property="og:image:alt" content="${SHARE.alt}">
${price ? html`<meta property="product:price:amount" content="${price.toFixed(2)}">
<meta property="product:price:currency" content="ILS">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${SHARE.alt}">
${ld ? ldJson(ld) : ''}`;
}

function layout(title: string, body: Html, { viewer = false, order = false, seo = {} as Seo } = {}) {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
${seoHead(title, seo)}
<meta name="theme-color" content="#ffffff">
<link rel="preload" href="${SHOP}/fonts/jost.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="${SHOP}/favicon.ico" sizes="48x48">
<link rel="icon" href="${SHOP}/icon.svg" type="image/svg+xml">
<link rel="icon" href="${SHOP}/favicon-96.png" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="${SHOP}/apple-touch-icon.png">
<link rel="manifest" href="${SHOP}/site.webmanifest">
<link rel="stylesheet" href="${asset('/site.css')}">
${viewer ? raw(`<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.175.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.175.0/examples/jsm/"}}</script>
<script type="module" src="${asset('/viewer.js')}"></script>`) : ''}
<script src="${asset('/track.js')}" defer></script>
${order ? raw(`<script src="${asset('/order.js')}" defer></script>`) : ''}
</head>
<body>
<header class="mast">
  <a class="maker" href="${SHOP}">Home</a>
  <nav aria-label="Shop"><a href="${SHOP}#cups">Cups</a><a href="${SHOP}#pesukim">Pesukim</a><a href="${SHOP}#pickup">Pickup</a></nav>
  <a class="mast-order" href="${SHOP}/order" ${order ? raw('aria-current="page"') : ''}>Order a cup</a>
</header>
<main>${body}</main>
<footer class="foot">
  <a class="foot-name" href="${SHOP}">Netilat yadayim cups</a>
  <nav aria-label="Footer"><a href="${SHOP}#cups">Cups</a><a href="${SHOP}#pesukim">Pesukim</a><a href="${SHOP}#pickup">Pickup</a><a href="${SHOP}/order">Order a cup</a></nav>
  <p>© ${new Date().getFullYear()} <a href="/">Ben Greenberg</a></p>
</footer>
</body>
</html>`.s;
}

/**
 * The washing clip and four photos kept with the site's files; they open the Photos section, ahead of uploads from the
 * admin. The photos fill a two-by-two beside the clip, views from above and from the front set corner to corner.
 */
const SHOP_PHOTOS = [
  { file: 'white-top', alt: 'Black cup with white raised letters reading נקי כפים ובר לבב, seen from above' },
  { file: 'black-pasuk', alt: 'Black cup with black raised letters reading שאו ידכם קדש, with a family name under it' },
  { file: 'black-front', alt: 'Black cup with black raised letters reading על נטילת ידיים' },
  { file: 'black-top', alt: 'A black-lettered cup from above on a wooden table' },
];
const SHOP_CLIP = { file: 'pour', alt: 'Water pouring from the cup over a hand at the sink, in slow motion', date: '2026-12-07' };

function shopFigures() {
  const photo = (p: (typeof SHOP_PHOTOS)[number], lead: boolean) => html`<figure class="photo">
    <img src="${asset(`/photos/${p.file}.jpg`)}" alt="${p.alt}" width="1440" height="1800" loading="${lead ? 'eager' : 'lazy'}">
  </figure>`;
  return [
    html`<figure class="photo clip">
      <video src="${asset(`/photos/${SHOP_CLIP.file}.mp4`)}" poster="${asset(`/photos/${SHOP_CLIP.file}.jpg`)}" aria-label="${SHOP_CLIP.alt}" width="720" height="900" autoplay muted loop playsinline preload="metadata"></video>
    </figure>`,
    ...SHOP_PHOTOS.map((p, i) => photo(p, i < 2)),
  ];
}

function mediaFigure(m: Row, lead = false) {
  return html`<figure class="photo">
    ${m.kind === 'video'
      ? html`<video src="${mediaUrl(m.file)}" ${m.poster ? raw(`poster="${mediaUrl(m.poster)}"`) : ''} aria-label="${m.caption || 'Netilat yadayim cup'}" controls playsinline preload="metadata"></video>`
      : html`<img src="${mediaUrl(m.file)}" alt="${m.caption || 'Netilat yadayim cup'}" loading="${lead ? 'eager' : 'lazy'}">`}
    ${m.caption ? html`<figcaption>${m.caption}</figcaption>` : ''}
  </figure>`;
}

function viewerBlock() {
  return html`<div class="viewer" data-viewer data-white="${asset('/models/white.json')}" data-galaxy="${asset('/models/galaxy.json')}">
    <img class="cup-still" src="${asset('/cup-white.webp')}" alt="Galaxy black cup with a domed top and raised white Hebrew letters">
    <canvas tabindex="0" aria-label="Cup view. Use the left and right arrow keys to turn the cup." aria-keyshortcuts="ArrowLeft ArrowRight" hidden></canvas>
    <div class="cup-picker" role="group" aria-label="View a cup" hidden>
      <button type="button" data-model="galaxy" aria-pressed="false">Black on black</button>
      <button type="button" data-model="white" aria-pressed="true">White on black</button>
    </div>
  </div>`;
}

const HOME_TITLE = 'Netilat Yadayim Cup with Your Choice of Pasuk';
const HOME_DESCRIPTION = `A black netilat yadayim washing cup with raised Hebrew letters and your choice of pasuk. ${shekel(standard.price)}, or ${shekel(custom.price)} with your own line or letter color. Pick up in ${config.city}.`;
export const PRODUCT_IMAGES = ['cup-1x1', 'cup-4x3', 'cup-16x9', 'cup-black-1x1'];

/** schema.org data for the home page: the site's name, and the cup as a Product with one Offer at its base price. */
function homeLd(media: Row[]) {
  const photos = [
    ...SHOP_PHOTOS.map((p) => abs(`${SHOP}/photos/${p.file}.jpg`)),
    ...media.filter((m) => m.kind === 'photo').map((m) => abs(mediaUrl(m.file))),
  ];
  const clip = {
    '@type': 'VideoObject',
    name: 'Washing with the cup',
    description: SHOP_CLIP.alt,
    thumbnailUrl: abs(`${SHOP}/photos/${SHOP_CLIP.file}.jpg`),
    contentUrl: abs(`${SHOP}/photos/${SHOP_CLIP.file}.mp4`),
    uploadDate: SHOP_CLIP.date,
  };
  const videos = [clip, ...media.filter((m) => m.kind === 'video').map((m) => ({
    '@type': 'VideoObject',
    name: m.caption || 'Netilat yadayim cup',
    description: m.caption || HOME_DESCRIPTION,
    ...(m.poster ? { thumbnailUrl: abs(mediaUrl(m.poster)) } : {}),
    contentUrl: abs(mediaUrl(m.file)),
    uploadDate: m.created_at,
  }))];
  const seller = { '@type': 'Person', name: config.maker, url: SITE_METADATA.siteUrl };
  return [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: abs(SHOP) },
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': abs(`${SHOP}#cup`),
      name: 'Netilat yadayim cup',
      description: `${HOME_DESCRIPTION} על נטילת ידיים is on the front; the pasuk goes on the back.`,
      url: abs(SHOP),
      image: [...photos, ...PRODUCT_IMAGES.map((f) => abs(`${SHOP}/share/${f}.jpg`))],
      ...(videos.length ? { subjectOf: videos } : {}),
      brand: { '@type': 'Brand', name: SITE_NAME },
      color: 'Black',
      offers: {
        '@type': 'Offer',
        url: abs(`${SHOP}/order`),
        price: standard.price.toFixed(2),
        priceCurrency: 'ILS',
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
        availableDeliveryMethod: 'https://schema.org/OnSitePickup',
        areaServed: { '@type': 'City', name: config.city },
        hasMerchantReturnPolicy: {
          '@type': 'MerchantReturnPolicy',
          applicableCountry: 'IL',
          returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
        },
        seller,
      },
    },
  ];
}

/** The four ways to order, each opening the order form with that choice made. */
const CARDS = [
  { img: 'card-black', name: 'Black letters', price: standard.price, href: `${SHOP}/order`,
    alt: 'Black cup with black raised letters' },
  { img: 'card-white', name: 'White letters', price: custom.price, href: `${SHOP}/order?option=custom&color=white`,
    alt: 'Black cup with white raised letters reading על נטילת ידיים' },
  { img: 'card-gold', name: 'Gold letters', price: custom.price, href: `${SHOP}/order?option=custom&color=gold`,
    alt: 'Black cup with gold raised letters reading על נטילת ידיים' },
  { img: 'card-pasuk', name: 'Your own pasuk', price: custom.price, href: `${SHOP}/order?option=custom&pasuk=other`,
    alt: 'The back of a cup with a pasuk in white letters' },
];

/** Where to pick up, from Settings, and that the time is set by email. */
const pickupLine = (pickup: string) => (pickup ? `${pickup}. I’ll email you to set a time.` : 'The address comes with your order confirmation.');

export function home(media: Row[], pickup = '') {
  return layout(HOME_TITLE, html`
<section class="hero">
  <div class="falls" aria-hidden="true"></div>
  <div class="hero-words">
    <h1>Netilat yadayim cups</h1>
    <p>Handmade to order, with the pasuk you choose.</p>
    <a class="button line" href="${SHOP}/order">Choose your lettering</a>
  </div>
  <div class="hero-cup">
    <svg class="ripples" viewBox="0 0 400 80" aria-hidden="true">
      <ellipse cx="200" cy="40" rx="70" ry="13"/><ellipse cx="200" cy="40" rx="70" ry="13"/><ellipse cx="200" cy="40" rx="70" ry="13"/>
    </svg>
    ${viewerBlock()}
  </div>
</section>

<section class="band" id="cups">
  <h2 class="drop">Choose your lettering</h2>
  <ul class="cards">${CARDS.map((c) => html`<li><a class="card" href="${c.href}">
    <span class="tile"><img src="${asset(`/share/${c.img}.jpg`)}" alt="${c.alt}" width="900" height="1100" loading="lazy"></span>
    <span class="card-name">${c.name}</span><span class="card-price">${shekel(c.price)}</span>
  </a></li>`)}</ul>
</section>

<section class="band album" id="photos">${shopFigures()}${media.map((m) => mediaFigure(m))}</section>

<section class="band promos" id="pickup">
  <div class="promo-wide">
    <img src="${asset('/share/banner.jpg')}" alt="Two cups on a dark glossy surface, one with white letters and one with a gold pasuk" width="1600" height="900" loading="lazy">
    <div>
      <h2>A gift for someone special</h2>
      <p>Choose the pasuk and white or gold letters, and put the family’s name under it.</p>
      <a class="button light" href="${SHOP}/order?option=custom&color=white">Make one as a gift</a>
    </div>
  </div>
  <div class="promo-side">
    <h2>${pickup ? 'Pickup' : `Pick up in ${config.city}`}</h2>
    <p>${pickupLine(pickup)}</p>
  </div>
</section>

<section class="band" id="pesukim">
  <h2 class="drop">Pick a pasuk for the back</h2>
  <ul class="verses">${config.pesukim.map((p) => html`<li><a class="verse" href="${SHOP}/order?pasuk=${p.id}">
    <span class="tile"><b lang="he" dir="rtl">${p.he}</b></span>
    <span class="verse-en">${p.en}</span>
    <span class="verse-foot"><small>${p.source}</small><span class="pick">Choose</span></span>
  </a></li>`)}
    <li><a class="verse own" href="${SHOP}/order?option=custom&pasuk=other">
      <span class="tile"><b>Your own pasuk</b></span>
      <span class="verse-en">Write in any pasuk, add a name under it, and pick white or gold letters.</span>
      <span class="verse-foot"><small>${shekel(custom.price)}</small><span class="pick">Write it in</span></span>
    </a></li>
  </ul>
  <p class="more"><a class="button" href="${SHOP}/order">Order a cup</a></p>
</section>

<section class="band care-notes">
  <p>Wash in cold or warm water only. No dishwasher.</p>
  <p>${config.return_policy}</p>
</section>`, { viewer: true, seo: { path: SHOP, description: HOME_DESCRIPTION, type: 'product', price: standard.price, ld: homeLd(media) } });
}

const checked = (a: unknown, b: unknown) => (a === b ? 'checked' : '');
/** Renders of the cup in each letter color, shown beside the order form. */
const CUP_RENDERS: Record<string, string> = { galaxy: '/share/card-black.jpg', white: '/share/card-white.jpg', gold: '/share/card-gold.jpg' };
const err = (errors: Errors, k: string) => (errors[k] ? html`<p class="error" id="${k}-error">${errors[k]}</p>` : '');

export function orderForm(values: Values = {}, errors: Errors = {}, pickup = '') {
  const option = values.option === 'custom' ? 'custom' : 'standard';
  const v: Values = { pasuk_id: config.pesukim[0].id, ...values };
  v.color ||= option === 'custom' ? 'white' : 'galaxy';
  const shown = option === 'custom' ? v.color : 'galaxy';
  const price = config.options[option].price;
  const listed = config.pesukim.find((p) => p.id === v.pasuk_id);
  const own = v.pasuk_id === 'other' && option === 'custom';
  return layout('Order a Netilat Yadayim Cup', html`
<form class="order" method="post" action="${SHOP}/order" novalidate data-option="${option}" data-deposit-percent="${config.deposit_percent}">
  <h1>Order a cup</h1>
  ${Object.keys(errors).length ? html`<p class="error-summary" role="alert">Check the marked fields below.</p>` : ''}

  <div class="lettering">
    <div class="letter-fields">
      <fieldset>
        <legend>Lettering</legend>
        ${Object.entries(config.options).map(([id, o]) => html`<label class="choice">
          <input type="radio" name="option" value="${id}" ${checked(option, id)} data-price="${o.price}">
          <span><strong>${o.name}</strong><span class="hint">${o.summary}</span></span><strong class="price">${shekel(o.price)}</strong>
        </label>`)}
      </fieldset>
      <fieldset>
        <legend>Pasuk for the back</legend>
        ${err(errors, 'pasuk')}
        ${config.pesukim.map((p) => html`<label class="choice verse-choice">
          <input type="radio" name="pasuk_id" value="${p.id}" ${checked(v.pasuk_id, p.id)} data-he="${p.he}">
          <span><b lang="he" dir="rtl">${p.he}</b><span class="hint">${p.en}. ${p.source}.</span></span>
        </label>`)}
        <div class="custom-only">
          <label class="choice"><input type="radio" name="pasuk_id" value="other" ${own ? 'checked' : ''} ${option === 'standard' ? 'disabled' : ''}><strong>My own pasuk</strong></label>
          <label class="field write-in">Your pasuk in Hebrew
            <input type="text" name="pasuk_other" lang="he" dir="rtl" maxlength="${config.pasuk_max}" value="${v.pasuk_other || ''}" ${option === 'standard' ? 'disabled' : ''}>
            <span class="hint">Up to ${config.pasuk_max} letters and spaces.</span>
          </label>
        </div>
      </fieldset>
      <fieldset class="custom-only">
        <legend>Letter color</legend>
        ${err(errors, 'color')}
        <div class="swatches">
          ${config.colors.map((c) => html`<label><input type="radio" name="color" value="${c.id}" ${checked(v.color, c.id)} data-hex="${c.hex}"><span class="chip" style="background:${c.hex}"></span>${c.name}</label>`)}
        </div>
        <label class="field">An extra line (optional)
          <input type="text" name="custom_line" dir="auto" maxlength="${config.custom_line_max}" value="${v.custom_line || ''}" placeholder="משפחת כהן">
          <span class="hint">A name or dedication under the pasuk. Up to ${config.custom_line_max} letters and spaces.</span>
        </label>${err(errors, 'custom_line')}
      </fieldset>
    </div>
    <aside class="proof" aria-label="Lettering preview" aria-live="polite">
      <figure class="proof-cup">
        <img data-cup data-shown="${shown}" src="${asset(CUP_RENDERS[shown])}" alt="Cup with ${colorOf(shown).name.toLowerCase()} letters" width="900" height="1100"
          ${raw(Object.entries(CUP_RENDERS).map(([id, src]) => `data-${id}="${asset(src)}"`).join(' '))}>
        <figcaption data-cup-name>${colorOf(shown).name} letters</figcaption>
      </figure>
      <div class="cupface" data-preview data-color="${shown}" style="--letter:${colorOf(shown).hex}">
        <div><small>Front</small><p lang="he" dir="rtl">על נטילת ידיים</p></div>
        <div><small>Back</small><p lang="he" dir="rtl" data-p-pasuk>${own ? v.pasuk_other : listed?.he}</p><p dir="auto" data-p-line>${option === 'custom' ? v.custom_line : ''}</p></div>
      </div>
    </aside>
  </div>

  <div class="checkout" id="paying">
    <fieldset>
      <legend>How can I reach you?</legend>
      <label class="field">Name<input type="text" name="name" autocomplete="name" value="${v.name || ''}" required></label>${err(errors, 'name')}
      <label class="field">Phone<input type="tel" name="phone" autocomplete="tel" value="${v.phone || ''}" required><span class="hint">I’ll text you when your cup is ready.</span></label>${err(errors, 'phone')}
      <label class="field">Email<input type="email" name="email" autocomplete="email" value="${v.email || ''}" required><span class="hint">I’ll email you the link to pay the deposit.</span></label>${err(errors, 'email')}
    </fieldset>
    <div>
      <fieldset>
        <legend>${pickup ? 'Pickup' : `Pick up in ${config.city}`}</legend>
        <p class="hint">${pickupLine(pickup)}</p>
        <label class="field">Anything else? (optional)<textarea name="notes" rows="2" maxlength="600">${v.notes || ''}</textarea></label>
      </fieldset>
      <div class="total">
        <p><span>Cup</span><strong data-total>${shekel(price)}</strong></p>
        <p><span>${config.deposit_percent}% deposit by ${depositBy}</span><strong data-deposit>${shekel(half(price))}</strong></p>
        <p><span>At pickup <small>${methods}</small></span><strong data-balance>${shekel(price - half(price))}</strong></p>
      </div>
      <p class="hint">${config.return_policy}</p>
      <button class="button" type="submit" data-submit>Send my order</button>
      <p class="hint">I’ll email you a ${depositBy} link for the <span data-deposit>${shekel(half(price))}</span> deposit.</p>
    </div>
  </div>
  <input type="hidden" name="utm_source"><input type="hidden" name="utm_medium"><input type="hidden" name="utm_campaign"><input type="hidden" name="first_referrer">
</form>`, { order: true, seo: {
    path: `${SHOP}/order`,
    description: `Choose the pasuk, an extra line and the letter color for your netilat yadayim cup. Half when you order, the rest at pickup in ${config.city}.`,
  } });
}

const STEPS: Record<string, string> = { deposit_paid: 'Deposit paid', printing: 'In the making', ready: 'Ready for pickup', done: 'Picked up' };

export function orderStatus(o: Row, pickupAddress: string) {
  const color = colorOf(o.color);
  const steps = ['deposit_paid', 'printing', 'ready', 'done'];
  const at = steps.indexOf(o.status);
  const updates: Record<string, string> = {
    deposit_paid: 'I’ll start on your cup soon.',
    printing: 'I’m making your cup now.',
    ready: 'Your cup is ready, and I’ll email you to set a pickup time.',
    done: 'Enjoy your cup.',
  };
  return layout(`Order ${ref(o.id)} | Netilat yadayim cups`, html`
<article class="status">
  <p class="ref">Order ${ref(o.id)}</p>
  ${o.status === 'awaiting_deposit' ? html`
    <h1>Your order is in</h1>
    <p>I’ll email ${o.email} a ${depositBy} link for the ${shekel(o.deposit)} deposit, and start on your cup once it’s paid.</p>`
  : o.status === 'cancelled' ? html`<h1>Order canceled</h1><p>If that’s a mistake, text me and I’ll sort it out.</p>`
  : html`
    <h1>Thanks, ${String(o.name).split(' ')[0]}</h1>
    <p>Your ${shekel(o.deposit)} deposit came through. ${updates[o.status]}</p>
    <ol class="steps">${steps.map((s, i) => html`<li class="${i <= at ? 'done' : ''}" ${i === at ? raw('aria-current="step"') : ''}>${STEPS[s]}</li>`)}</ol>
    ${o.status !== 'done' ? html`<p>The remaining ${shekel(o.price - o.deposit)} is due at pickup. I take ${methods}.</p>` : ''}`}
  <div class="cupface" data-color="${color.id}" style="--letter:${color.hex}">
    <div><small>Front</small><p lang="he" dir="rtl">על נטילת ידיים</p></div>
    <div><small>Back</small><p lang="he" dir="rtl">${o.pasuk_text}</p>${o.custom_line ? html`<p dir="auto">${o.custom_line}</p>` : ''}</div>
  </div>
  <dl class="receipt">
    <dt>Cup</dt><dd>${shekel(o.price)}, ${config.options[o.option as 'standard' | 'custom'].name.toLowerCase()}</dd>
    <dt>Pasuk</dt><dd>${o.pasuk_source || 'Your own pasuk'}</dd>
    <dt>Letter color</dt><dd>${color.name}</dd>
    <dt>Pickup</dt><dd>${pickupAddress || config.city}</dd>
  </dl>
  <p class="hint">Save this link to check on your cup.</p>
</article>`);
}

export function notFound() {
  return layout('Page not found', html`<div class="status"><h1>That page isn’t here</h1><a href="${SHOP}">Back to the cups</a></div>`);
}
