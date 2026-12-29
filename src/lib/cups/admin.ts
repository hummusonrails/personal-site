// The cup shop's admin pages, inside the site admin at /admin/cups. Every form posts to /api/admin/cups and comes back.
import { html, raw, shekel, jlm, SHOP_URL, asset, type Html } from './html';
import { config, STATUSES, colorOf } from './orders';
import { ref, type Row, type Settings } from './db';
import { channel } from './analytics';
import { mediaUrl, PRODUCT_IMAGES } from './site';

export const A = '/admin/cups';
export const P = '/api/admin/cups';

export const NAV: [string, string][] = [
  ['Today', A], ['Orders', `${A}/orders`], ['Unpaid deposits', `${A}/unpaid`], ['Revenue', `${A}/revenue`],
  ['Analytics', `${A}/analytics`], ['Links', `${A}/links`], ['Photos', `${A}/photos`], ['Sharing', `${A}/sharing`],
  ['Settings', `${A}/settings`], ['Audit log', `${A}/audit`],
];

const statusTag = (s: string) => html`<span class="tag s-${s}">${STATUSES[s] || s}</span>`;
const tile = (label: string, value: unknown, sub = '', href = '') => html`<div class="tile">${href ? raw(`<a href="${href}">`) : ''}<span class="tile-label">${label}</span><strong>${value}</strong>${sub ? html`<span class="tile-sub">${sub}</span>` : ''}${href ? raw('</a>') : ''}</div>`;
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
const wa = (phone: string, text: string) => {
  let d = String(phone).replace(/\D/g, '');
  if (d.startsWith('0')) d = '972' + d.slice(1);
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
};
const first = (name: unknown) => String(name).split(' ')[0];
// "2026-12-29" and "2026-12" as they read elsewhere in the admin
const dayLabel = (d: string) => new Date(`${d}T00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthLabel = (m: string) => new Date(`${m}-01T00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const depositBy =new Intl.ListFormat('en-US', { type: 'disjunction', style: 'short' }).format(config.deposit_methods);
const payLinks = (s: Settings) => Object.entries(s.pay_links).filter(([, url]) => url);
const orderUrl = (o: Row) => `${SHOP_URL}/order/${o.token}`;

/** The message asking for the deposit, with the Bit link from Settings. */
function depositText(o: Row, s: Settings) {
  const links = payLinks(s);
  return [`Hi ${first(o.name)},`, '',
    `Thanks for ordering a netilat yadayim cup (${ref(o.id)}). To start on it, please send the ${shekel(o.deposit)} deposit by ${depositBy}${links.length ? ':' : '.'}`,
    ...links.map(([method, url]) => (links.length > 1 ? `${method}: ${url}` : url)), '',
    s.pickup_address
      ? `The other ${shekel(o.price - o.deposit)} is due at pickup, ${s.pickup_address[0].toLowerCase()}${s.pickup_address.slice(1)}. I’ll email you when it’s ready and we’ll set a time.`
      : `The other ${shekel(o.price - o.deposit)} is due when you pick it up in ${config.city}.`, '',
    `Your order: ${orderUrl(o)}`, '', first(config.maker)].join('\n');
}
const depositMail = (o: Row, s: Settings) => `mailto:${o.email}?subject=${encodeURIComponent(`Your netilat yadayim cup, ${ref(o.id)}`)}&body=${encodeURIComponent(depositText(o, s))}`;
const noLinks = (s: Settings) => (payLinks(s).length ? '' : html`<p class="hint">Add your Bit link on the <a href="${A}/settings">Settings</a> page and they go into the message.</p>`);
const backField = (back: string) => (back ? html`<input type="hidden" name="back" value="${back}">` : '');
const depositForm = (o: Row, back = '') => html`<form method="post" action="${P}/orders/${o.id}/deposit" class="row-form">
  ${backField(back)}<select name="method" aria-label="Paid by">${config.balance_methods.map((m) => html`<option>${m}</option>`)}</select>
  <button class="btn small">${shekel(o.deposit)} deposit received</button></form>`;
const balanceDue = (o: Row) => (o.balance_paid_at || ['awaiting_deposit', 'cancelled'].includes(o.status) ? 0 : o.price - o.deposit);
const readyText = (o: Row, s: Settings) => `Hi ${first(o.name)}, your netilat yadayim cup is ready! The balance is ${shekel(o.price - o.deposit)}, by ${config.balance_methods.map((m) => (m === 'Cash' ? 'cash' : m)).join(', ').replace(/, ([^,]*)$/, ' or $1')}. ${s.pickup_address ? `Pickup is ${s.pickup_address[0].toLowerCase()}${s.pickup_address.slice(1)}. ` : ''}What time works for you to pick it up?`;
const letters = (o: Row) => colorOf(o.color).name.split(',')[0];

function orderRows(orders: Row[]) {
  if (!orders.length) return html`<p class="empty">No orders here.</p>`;
  return html`<table class="grid"><thead><tr><th>Order</th><th>Placed</th><th>Name</th><th>Cup</th><th>Pasuk</th><th>Line</th><th>Letters</th><th>Status</th><th class="num">Balance due</th></tr></thead><tbody>
  ${orders.map((o) => html`<tr>
    <td><a href="${A}/orders/${o.id}">${ref(o.id)}</a></td><td>${jlm(o.created_at)}</td><td>${o.name}</td>
    <td>${shekel(o.price)}</td><td class="he-cell" lang="he" dir="rtl">${o.pasuk_text}</td><td class="he-cell" dir="auto">${o.custom_line || ''}</td>
    <td>${letters(o)}</td>
    <td>${statusTag(o.status)}</td><td class="num">${balanceDue(o) ? shekel(balanceDue(o)) : ''}</td></tr>`)}
  </tbody></table>`;
}

export function today({ queue, ready, unpaid, money, visitorsToday, visitors7, settings }: Row) {
  const toPrint = queue.filter((o: Row) => o.status === 'deposit_paid'), printing = queue.filter((o: Row) => o.status === 'printing');
  return html`
<div class="tiles">
  ${tile('To print', toPrint.length, toPrint.length ? `oldest ${ago(toPrint[0].deposit_paid_at)}` : '', `${A}/orders?status=deposit_paid`)}
  ${tile('Printing', printing.length, '', `${A}/orders?status=printing`)}
  ${tile('Ready to hand over', ready.length, '', `${A}/orders?status=ready`)}
  ${tile('Balance to collect', shekel(money.outstanding), 'on paid orders not yet handed over')}
  ${tile('Unpaid deposits', unpaid, 'orders waiting on the deposit', `${A}/unpaid`)}
  ${tile('Collected this month', shekel(money.month), 'deposits and balances', `${A}/revenue`)}
  ${tile('Visitors today', visitorsToday, `${visitors7} in the last 7 days`, `${A}/analytics`)}
</div>
<h2>Next to print</h2>
${queue.length ? html`<table class="grid"><thead><tr><th>Order</th><th>Paid</th><th>Back of the cup</th><th>Letters</th><th>Status</th><th></th></tr></thead><tbody>
${queue.map((o: Row) => html`<tr><td><a href="${A}/orders/${o.id}">${ref(o.id)}</a> ${o.name}</td><td>${jlm(o.deposit_paid_at)}</td>
  <td class="he-cell" lang="he" dir="rtl">${o.pasuk_text}${o.custom_line ? html`<br><small dir="auto">${o.custom_line}</small>` : ''}</td>
  <td>${letters(o)}</td><td>${statusTag(o.status)}</td>
  <td><form method="post" action="${P}/orders/${o.id}/status"><input type="hidden" name="status" value="${o.status === 'deposit_paid' ? 'printing' : 'ready'}">${backField(A)}<button class="btn small">${o.status === 'deposit_paid' ? 'Started printing' : "It's ready"}</button></form></td></tr>`)}
</tbody></table>` : html`<p class="empty">Nothing to print. Paid orders show up here.</p>`}
<h2>Ready to hand over</h2>
${ready.length ? html`<table class="grid"><thead><tr><th>Order</th><th>Phone</th><th class="num">Balance</th><th></th></tr></thead><tbody>
${ready.map((o: Row) => html`<tr><td><a href="${A}/orders/${o.id}">${ref(o.id)}</a> ${o.name}</td>
  <td>${o.phone}</td><td class="num">${shekel(balanceDue(o))}</td>
  <td><a class="btn small ghost" href="${wa(o.phone, readyText(o, settings))}" target="_blank" rel="noopener">WhatsApp ${first(o.name)}</a></td></tr>`)}
</tbody></table>` : html`<p class="empty">Nothing waiting to go out.</p>`}`;
}

export function ordersPage(orders: Row[], status: string, counts: Record<string, number>) {
  const chips: [string, string][] = [['', 'All'], ...Object.entries(STATUSES)];
  return html`<div class="chips">${chips.map(([s, label]) => html`<a class="chip ${status === s ? 'on' : ''}" href="${A}/orders${s ? `?status=${s}` : ''}">${label} <span>${s ? counts[s] || 0 : Object.values(counts).reduce((a, b) => a + b, 0)}</span></a>`)}</div>
  ${orderRows(orders)}
  <p class="actions"><a class="btn ghost" href="${P}/orders.csv${status ? `?status=${status}` : ''}">Download CSV</a></p>`;
}

/** Split a pasuk over two lines when it's long, at the space nearest the middle. */
function pasukLines(text: string) {
  if (text.length <= 16) return [text];
  const mid = text.length / 2;
  const cut = [...text.matchAll(/ /g)].map((m) => m.index!).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0];
  return cut ? [text.slice(0, cut), text.slice(cut + 1)] : [text];
}

export function orderDetail(o: Row, events: Row[], s: Settings) {
  const c = colorOf(o.color);
  const lines = pasukLines(o.pasuk_text);
  const scad = [
    `-D 'pasuk=[${lines.map((l) => JSON.stringify(l)).join(', ')}]'`,
    `-D 'family=${JSON.stringify(o.custom_line || '')}'`,
    `-D 'layout="front_back"'`,
    o.color === 'galaxy' ? `-D 'part="cup"'  # one color` : `-D 'part="body"' / -D 'part="letters"'  # letters on slot 2: ${c.name}`,
  ].join('\n');
  return html`
<p class="back"><a href="${A}/orders">All orders</a></p>
<div class="cols">
  <section>
    <p>${statusTag(o.status)}</p>
    <dl class="kv">
      <dt>Placed</dt><dd>${jlm(o.created_at)}</dd>
      <dt>Cup</dt><dd>${shekel(o.price)}, ${config.options[o.option as 'standard' | 'custom'].name.toLowerCase()}</dd>
      <dt>Phone</dt><dd><a href="tel:${o.phone}">${o.phone}</a>, <a href="${wa(o.phone, `Hi ${first(o.name)}, it's Ben about your netilat yadayim cup.`)}" target="_blank" rel="noopener">WhatsApp</a></dd>
      <dt>Email</dt><dd><a href="mailto:${o.email}">${o.email}</a></dd>
      ${o.notes ? html`<dt>Their note</dt><dd class="pre">${o.notes}</dd>` : ''}
      <dt>Deposit</dt><dd>${o.deposit_paid_at ? `${shekel(o.deposit)} paid${o.deposit_method ? ` by ${o.deposit_method}` : ''} ${jlm(o.deposit_paid_at)}` : `${shekel(o.deposit)} not paid yet`}</dd>
      <dt>Balance</dt><dd>${o.balance_paid_at ? `${shekel(o.price - o.deposit)} paid by ${o.balance_method} ${jlm(o.balance_paid_at)}` : `${shekel(o.price - o.deposit)} due at pickup`}</dd>
      <dt>Came from</dt><dd>${o.utm_campaign ? `${o.utm_campaign} (${o.utm_source || '?'} / ${o.utm_medium || '?'})` : o.referrer ? o.referrer : 'Direct'}</dd>
      <dt>Their page</dt><dd><a href="${orderUrl(o)}" target="_blank">${orderUrl(o)}</a></dd>
    </dl>
    <h3>What to print</h3>
    <div class="cupface" style="--ink:${o.color === 'galaxy' ? '#55555b' : c.hex}">
      <p><small>Front</small><span lang="he" dir="rtl">על נטילת ידיים</span></p>
      <p><small>Back</small>${lines.map((l) => html`<span lang="he" dir="rtl">${l}</span>`)}${o.custom_line ? html`<span class="small" dir="auto">${o.custom_line}</span>` : ''}</p>
    </div>
    <p class="hint">Letters: ${c.name}. For netilat-cup/cup.scad (size_scale 1.15):</p>
    <pre class="code">${scad}</pre>
  </section>
  <section>
    <h3>Status</h3>
    <form method="post" action="${P}/orders/${o.id}/status" class="stack">
      <select name="status">${Object.entries(STATUSES).map(([st, l]) => html`<option value="${st}" ${st === o.status ? 'selected' : ''}>${l}</option>`)}</select>
      <button class="btn ghost">Save status</button>
    </form>
    ${o.status === 'ready' ? html`<p><a class="btn ghost" href="${wa(o.phone, readyText(o, s))}" target="_blank" rel="noopener">Tell ${first(o.name)} it's ready on WhatsApp</a></p>` : ''}
    <h3>Deposit</h3>
    ${o.deposit_paid_at ? html`<p>${shekel(o.deposit)} paid${o.deposit_method ? ` by ${o.deposit_method}` : ''}.</p><form method="post" action="${P}/orders/${o.id}/deposit"><input type="hidden" name="undo" value="1"><button class="btn ghost small">Undo</button></form>`
      : o.status === 'cancelled' ? html`<p class="hint">Cancelled.</p>` : html`<p><a class="btn ghost" href="${depositMail(o, s)}">Email ${first(o.name)} the deposit link</a> <a class="btn ghost" href="${wa(o.phone, depositText(o, s))}" target="_blank" rel="noopener">WhatsApp it</a></p>${noLinks(s)}${depositForm(o)}`}
    <h3>Balance</h3>
    ${!o.deposit_paid_at && !o.balance_paid_at ? html`<p class="hint">${shekel(o.price - o.deposit)} due at pickup, once the deposit is in.</p>`
      : o.balance_paid_at ? html`<p>Paid by ${o.balance_method}.</p><form method="post" action="${P}/orders/${o.id}/balance"><input type="hidden" name="undo" value="1"><button class="btn ghost small">Undo</button></form>`
      : html`<form method="post" action="${P}/orders/${o.id}/balance" class="stack">
        <select name="method">${config.balance_methods.map((m) => html`<option>${m}</option>`)}</select>
        <button class="btn">${shekel(o.price - o.deposit)} balance received</button></form>`}
    <h3>Note to yourself</h3>
    <form method="post" action="${P}/orders/${o.id}/note" class="stack">
      <textarea name="note" rows="4">${o.admin_note || ''}</textarea><button class="btn ghost">Save note</button>
    </form>
    <h3>Visit</h3>
    ${events.length ? html`<ol class="timeline">${events.map((e) => html`<li><span>${jlm(e.ts)}</span> ${e.type.replace(/_/g, ' ')} ${e.path || ''}</li>`)}</ol>` : html`<p class="hint">No visit recorded.</p>`}
    <h3>Delete</h3>
    <form method="post" action="${P}/orders/${o.id}/delete">
      <p class="hint">For a test or spam order. It comes off every list, count and total.</p>
      <button class="btn small ghost danger" data-confirm="Delete ${ref(o.id)} from ${o.name}? It can't be brought back.">Delete order</button>
    </form>
  </section>
</div>`;
}

export function unpaidPage(orders: Row[], s: Settings) {
  const back = `${A}/unpaid`;
  return html`${noLinks(s)}
  ${orders.length ? html`<table class="grid"><thead><tr><th>Order</th><th>Sent</th><th>Name</th><th class="num">Deposit</th><th>Ask for it</th><th>Paid</th><th></th></tr></thead><tbody>
  ${orders.map((o) => html`<tr><td><a href="${A}/orders/${o.id}">${ref(o.id)}</a></td><td>${ago(o.created_at)}</td><td>${o.name}<br><small>${o.email}<br>${o.phone}</small></td>
    <td class="num">${shekel(o.deposit)}</td>
    <td><a class="btn small ghost" href="${depositMail(o, s)}">Email</a> <a class="btn small ghost" href="${wa(o.phone, depositText(o, s))}" target="_blank" rel="noopener">WhatsApp</a></td>
    <td>${depositForm(o, back)}</td>
    <td><form method="post" action="${P}/orders/${o.id}/status"><input type="hidden" name="status" value="cancelled">${backField(back)}<button class="btn small ghost">Cancel</button></form></td></tr>`)}
  </tbody></table>` : html`<p class="empty">No orders waiting on a deposit.</p>`}`;
}

/** Bar chart as inline SVG. rows: [{label, values: [n, ...]}], one color per value. */
function bars(rows: { label: string; values: number[] }[], { colors = ['var(--cups-ink)'], format = (n: number) => String(n), height = 180 } = {}) {
  if (!rows.length) return html`<p class="empty">No data yet.</p>`;
  const max = Math.max(1, ...rows.map((r) => r.values.reduce((a, b) => a + b, 0)));
  const w = Math.max(8, Math.min(48, Math.floor(760 / rows.length) - 6)), gap = 6, W = rows.length * (w + gap), H = height;
  const every = Math.ceil(rows.length / 12);
  return html`<figure class="chart"><svg viewBox="0 0 ${W} ${H + 24}" width="100%" preserveAspectRatio="xMinYMin meet" role="img">
  ${rows.map((r, i) => {
    let y = H;
    return html`<g><title>${r.label}: ${r.values.map(format).join(' + ')}</title>${r.values.map((v, k) => {
      const h = (v / max) * (H - 4); y -= h;
      return html`<rect x="${i * (w + gap)}" y="${y}" width="${w}" height="${Math.max(h, v ? 1 : 0)}" style="fill:${colors[k % colors.length]}"></rect>`;
    })}${i % every === 0 ? html`<text x="${i * (w + gap) + w / 2}" y="${H + 16}" text-anchor="middle">${r.label}</text>` : ''}</g>`;
  })}
  <line x1="0" x2="${W}" y1="${H}" y2="${H}" class="axis"></line>
  </svg></figure>`;
}

const barList = (rows: Row[], { label = 'label', n = 'n', fmt = (x: number) => String(x) } = {}) => {
  if (!rows.length) return html`<p class="empty">Nothing yet.</p>`;
  const max = Math.max(...rows.map((r) => r[n]));
  return html`<ul class="barlist">${rows.map((r) => html`<li><span class="bl-label" dir="auto">${r[label] ?? '?'}</span><span class="bl-bar"><i style="width:${(100 * r[n]) / max}%"></i></span><span class="bl-n">${fmt(r[n])}</span></li>`)}</ul>`;
};

export function revenuePage(r: Row) {
  const colors = ['var(--cups-ink)', 'var(--cups-gold)'];
  return html`
<div class="tiles">
  ${tile('Collected', shekel(r.collected), `${shekel(r.deposits)} deposits, ${shekel(r.balances)} balances`)}
  ${tile('Still to collect', shekel(r.outstanding), 'balances on paid orders')}
  ${tile('Paid orders', r.paidOrders, r.paidOrders ? `average ${shekel(Math.round(r.booked / r.paidOrders))}` : '')}
  ${tile('Booked', shekel(r.booked), 'value of orders with a deposit')}
</div>
<h2>Collected by month</h2>
${r.months.length ? html`<p class="legend"><i style="background:${colors[0]}"></i> Deposits <i style="background:${colors[1]}"></i> Balances</p>` : ''}
${bars(r.months.map((m: Row) => ({ label: monthLabel(m.month), values: [m.deposits, m.balances] })), { colors, format: shekel })}
<div class="cols even">
  <section><h3>By cup</h3>${barList(r.byOption, { fmt: (n) => `${n} order${n === 1 ? '' : 's'}` })}</section>
  <section><h3>By method</h3>${barList(r.byMethod, { fmt: shekel })}</section>
</div>
${r.months.length ? html`<h2>Months</h2>
<table class="grid"><thead><tr><th>Month</th><th class="num">Orders paid</th><th class="num">Deposits</th><th class="num">Balances</th><th class="num">Collected</th></tr></thead><tbody>
${r.months.slice().reverse().map((m: Row) => html`<tr><td>${monthLabel(m.month)}</td><td class="num">${m.orders}</td><td class="num">${shekel(m.deposits)}</td><td class="num">${shekel(m.balances)}</td><td class="num">${shekel(m.deposits + m.balances)}</td></tr>`)}
</tbody></table>` : ''}`;
}

export const RANGES: [string, string][] = [['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All time']];

export function analyticsPage(a: Row, range: string) {
  const top = a.funnel[0][1] || 0;
  return html`
<div class="chips">${RANGES.map(([k, l]) => html`<a class="chip ${range === k ? 'on' : ''}" href="${A}/analytics?range=${k}">${l}</a>`)}<span class="live ${a.live ? 'on' : ''}">${a.live} on the shop now</span></div>
<div class="tiles">
  ${tile('Visitors', a.visitors, `${a.pageviews} page views`)}
  ${tile('Orders sent', a.orders)}
  ${tile('Deposits paid', a.paid)}
  ${tile('Visitors who paid', top ? `${((100 * a.paid) / top).toFixed(1)}%` : 'None yet')}
</div>
<h2>Visitors by day</h2>
${bars(a.byDay.map((d: Row) => ({ label: dayLabel(d.day), values: [d.visitors] })))}
<h2>From visit to deposit</h2>
<table class="grid funnel"><tbody>${a.funnel.map(([label, n]: [string, number], i: number) => html`<tr><td>${label}</td><td class="bar-cell"><span class="bl-bar"><i style="width:${top ? (100 * n) / top : 0}%"></i></span></td><td class="num">${n}</td><td class="num muted">${i && a.funnel[i - 1][1] ? `${Math.round((100 * n) / a.funnel[i - 1][1])}% of the step before` : ''}</td></tr>`)}</tbody></table>
<div class="cols even">
  <section><h3>How they found the shop</h3>${barList(a.channels.map(([label, n]: [string, number]) => ({ label, n })))}</section>
  <section><h3>Sites that sent visitors</h3>${barList(a.referrers)}</section>
  <section><h3>Pages</h3>${barList(a.pages)}</section>
  <section><h3>Devices</h3>${barList(a.devices)}</section>
  <section><h3>Browser language</h3>${barList(a.langs)}</section>
  <section><h3>Pesukim ordered</h3>${barList(a.pesukim)}</section>
</div>
<h2>Campaigns</h2>
${a.campaigns.length ? html`<table class="grid"><thead><tr><th>Campaign</th><th>Source / medium</th><th class="num">Visitors</th><th class="num">Paid orders</th><th class="num">Value</th></tr></thead><tbody>
${a.campaigns.map((c: Row) => html`<tr><td>${c.campaign}</td><td>${c.source || '?'} / ${c.medium || '?'}</td><td class="num">${c.visitors}</td><td class="num">${c.paid}</td><td class="num">${shekel(c.value)}</td></tr>`)}</tbody></table>`
  : html`<p class="empty">No tagged visits yet. Make a tracked link on the <a href="${A}/links">Links</a> page.</p>`}
<h2>Latest activity</h2>
${a.recent.length ? html`<table class="grid"><thead><tr><th>When</th><th>What</th><th>Page</th><th>Came from</th><th>Device</th></tr></thead><tbody>
${a.recent.map((e: Row) => html`<tr><td>${jlm(e.ts)}</td><td>${e.type.replace(/_/g, ' ')}</td><td>${e.path}</td><td>${e.utm_campaign || e.referrer || channel(e)}</td><td>${e.device}</td></tr>`)}</tbody></table>` : html`<p class="empty">No visits yet.</p>`}
<p class="hint">Visitors are counted without cookies and without storing addresses: a visitor is a hash that changes every day. Bots and your own visits while signed in to the admin are left out.</p>`;
}

const PRESETS = [['instagram', 'social'], ['facebook', 'social'], ['whatsapp', 'messaging'], ['flyer', 'qr'], ['email', 'email'], ['shul', 'print']];
export const LINK_TARGETS = ['/', '/order', '/order?option=custom'];
export function linksPage(links: Row[], form: Row = {}) {
  return html`<p class="lede">A short link that sends people to the shop with the campaign tagged, so Analytics shows what it brought in.</p>
<form method="post" action="${P}/links" class="inline-form">
  <label>Name<input name="label" value="${form.label || ''}" placeholder="Shul flyer, Chanukah" required></label>
  <label>Source<input name="utm_source" list="sources" value="${form.utm_source || ''}" placeholder="flyer" required></label>
  <datalist id="sources">${PRESETS.map(([s]) => html`<option value="${s}">`)}</datalist>
  <label>Medium<input name="utm_medium" list="mediums" value="${form.utm_medium || ''}" placeholder="qr" required></label>
  <datalist id="mediums">${[...new Set(PRESETS.map(([, m]) => m))].map((m) => html`<option value="${m}">`)}</datalist>
  <label>Campaign<input name="utm_campaign" value="${form.utm_campaign || ''}" placeholder="chanukah-2026" required></label>
  <label>Opens<select name="target"><option value="/">Home page</option><option value="/order">Order form</option><option value="/order?option=custom">Order form, ₪${config.options.custom.price} cup</option></select></label>
  <button class="btn">Make the link</button>
</form>
${links.length ? html`<table class="grid"><thead><tr><th>Name</th><th>Link</th><th>Tags</th><th class="num">Clicks</th><th class="num">Paid orders</th><th>QR code</th><th></th></tr></thead><tbody>
${links.map((l) => html`<tr><td>${l.label}</td><td><code>${SHOP_URL}/go/${l.slug}</code></td><td>${l.utm_source} / ${l.utm_medium} / ${l.utm_campaign}</td>
  <td class="num">${l.clicks}</td><td class="num">${l.paid}</td>
  <td><a href="${P}/links/${l.id}/qr.svg" download="${l.slug}-qr.svg">SVG</a>, <a href="${P}/links/${l.id}/qr.png" download="${l.slug}-qr.png">PNG</a></td>
  <td><form method="post" action="${P}/links/${l.id}/delete"><button class="btn small ghost">Remove</button></form></td></tr>`)}
</tbody></table>` : html`<p class="empty">No links yet.</p>`}`;
}

export function photosPage(items: Row[]) {
  return html`<p class="lede">Photos and videos for the shop. They go in the Photos section on the home page, after the four photos and the washing clip that come with the site. Photos are resized to 2400 px in your browser before they upload. Videos keep their format, up to 300 MB, and get a poster frame from their first second.</p>
<form class="inline-form" data-media-upload>
  <label>Files<input type="file" name="files" accept="image/*,video/*,.heic,.mov" multiple required></label>
  <label>Caption (optional)<input name="caption" maxlength="200" placeholder="Washing before hamotzi"></label>
  <button class="btn">Upload</button>
  <p class="hint" data-upload-status role="status"></p>
</form>
${items.length ? html`<div class="media-grid">${items.map((m, i) => html`<figure class="${m.hidden ? 'hidden' : ''}">
  ${m.kind === 'video' ? html`<video src="${mediaUrl(m.file)}" ${m.poster ? raw(`poster="${mediaUrl(m.poster)}"`) : ''} controls preload="none"></video>` : html`<img src="${mediaUrl(m.file)}" alt="" loading="lazy">`}
  <form method="post" action="${P}/media/${m.id}" class="stack">
    <input name="caption" value="${m.caption || ''}" placeholder="Caption" maxlength="200">
    <div class="row">
      <button class="btn small ghost" name="do" value="caption">Save caption</button>
      ${i ? html`<button class="btn small ghost" name="do" value="up">Earlier</button>` : ''}
      ${i < items.length - 1 ? html`<button class="btn small ghost" name="do" value="down">Later</button>` : ''}
      <button class="btn small ghost" name="do" value="${m.hidden ? 'show' : 'hide'}">${m.hidden ? 'Show on the shop' : 'Hide'}</button>
      <button class="btn small ghost danger" name="do" value="remove" data-confirm="Delete ${m.file}? It can't be brought back.">Delete</button>
    </div>
  </form>
  <figcaption>${i === 0 ? 'Leads the home page. ' : ''}${m.hidden ? 'Hidden. ' : ''}${m.file}, ${(m.size / 1e6).toFixed(1)} MB</figcaption>
</figure>`)}</div>` : html`<p class="empty">No photos yet. Until there are, the home page shows the 3D models of the two cups.</p>`}`;
}

/** What the home page gives link previews, search engines and phones: the images, icons and tags as sent. */
export function sharingPage({ meta, head }: { meta: Record<string, string>; head: string }) {
  const host = new URL(SHOP_URL).host;
  const img = (f: string) => asset(f);
  return html`
<h2>Link preview</h2>
<p class="hint">Roughly how a shared link to the shop looks in chats and on social sites.</p>
<div class="share-card">
  <img src="${img('/share/og.jpg')}" alt="${meta['og:image:alt']}">
  <div><small>${host}</small><strong>${meta['og:title']}</strong><p>${meta['og:description']}</p></div>
</div>
<p class="hint">Small previews crop to a square from the middle:</p>
<div class="share-square"><img src="${img('/share/og.jpg')}" alt=""></div>

<h2>Search result</h2>
<div class="serp">
  <div class="serp-site"><img src="${img('/favicon-96.png')}" alt=""><span><b>${meta['og:site_name']}</b><small>${SHOP_URL}</small></span></div>
  <a>${meta.title}</a>
  <p>${meta.description}</p>
</div>

<h2>Share image</h2>
<p class="hint">1200 × 630, <a href="${img('/share/og.jpg')}" target="_blank">open full size</a>.</p>
<img class="share-full" src="${img('/share/og.jpg')}" alt="">

<h2>Product images for search</h2>
<p class="hint">Square, 4:3 and 16:9, as Google asks for. Photos you add on the Photos page are listed ahead of these.</p>
<div class="share-grid">${PRODUCT_IMAGES.map((f) => html`<a href="${img(`/share/${f}.jpg`)}" target="_blank"><img src="${img(`/share/${f}.jpg`)}" alt=""></a>`)}</div>

<h2>Icons</h2>
<div class="icon-row">
  ${[16, 32, 48, 96].map((n) => html`<figure><img src="${img('/icon.svg')}" width="${n}" height="${n}" alt=""><figcaption>${n} px</figcaption></figure>`)}
  <figure><img src="${img('/apple-touch-icon.png')}" width="90" height="90" class="ios" alt=""><figcaption>iPhone home screen</figcaption></figure>
  <figure><img src="${img('/icon-192.png')}" width="96" height="96" alt=""><figcaption>Android</figcaption></figure>
  <figure><img src="${img('/icon-mask.png')}" width="96" height="96" class="mask" alt=""><figcaption>Android, round</figcaption></figure>
</div>

<h2>Tags on the home page</h2>
<pre class="tags">${head}</pre>`;
}

export function settingsPage(s: Settings) {
  return html`<p class="lede">The links buyers use to pay the deposit, and where they pick up. The pickup spot goes in the deposit and cup-ready messages, and on a buyer's order page once the deposit is in. Write it the way you'd say it, like "In front of Holy Bagel, Modi'in".</p>
<form method="post" action="${P}/settings" class="stack wide">
  ${config.deposit_methods.map((m) => html`<label>${m} payment link<input type="url" name="pay_link_${m.toLowerCase()}" value="${s.pay_links[m] || ''}" placeholder="https://"></label>`)}
  <label>Pickup spot<input name="pickup_address" value="${s.pickup_address}" maxlength="200"></label>
  <button class="btn">Save settings</button>
</form>
<p class="hint">Prices, pesukim and letter colors are in src/data/cups.json in the site's repo.</p>`;
}

export function auditPage(rows: Row[]) {
  return rows.length ? html`<table class="grid"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Detail</th></tr></thead><tbody>
${rows.map((r) => html`<tr><td>${jlm(r.ts)}</td><td>${r.actor}</td><td>${r.action}</td><td>${r.detail || ''}</td></tr>`)}</tbody></table>` : html`<p class="empty">Nothing recorded yet.</p>`;
}

export const notFound = (): Html => html`<p>No such page. <a href="${A}">Back to Today</a></p>`;
