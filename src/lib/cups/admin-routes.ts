// What each cup admin page shows, and what each admin form does.
import QRCode from 'qrcode';
import { all, get, one, run, now, ref, audit, getSettings, setSetting, type Row } from './db';
import { config, STATUSES, getOrderById, markDeposit, undoDeposit } from './orders';
import { report, jlmMidnight, visitorsSince, visitOf } from './analytics';
import { listMedia, startMedia, addPart, finishMedia, removeMedia, moveMedia, clearStale } from './media';
import { SHOP, SHOP_URL, type Html } from './html';
import * as admin from './admin';
import * as site from './site';

const { A } = admin;

/** Badge counts for the admin menu: orders to print, and orders waiting on a deposit. */
export async function counts() {
  const [toPrint, unpaid] = await Promise.all([
    one("SELECT COUNT(*) n FROM cups_orders WHERE status = 'deposit_paid'"),
    one("SELECT COUNT(*) n FROM cups_orders WHERE status = 'awaiting_deposit'"),
  ]);
  return { [A]: toPrint, [`${A}/unpaid`]: unpaid };
}

async function money() {
  const month = new Date().toISOString().slice(0, 7);
  return {
    outstanding: await one("SELECT SUM(price - deposit) n FROM cups_orders WHERE deposit_paid_at IS NOT NULL AND balance_paid_at IS NULL AND status != 'cancelled'"),
    month: (await one('SELECT SUM(deposit) n FROM cups_orders WHERE substr(deposit_paid_at, 1, 7) = ?', month))
      + (await one('SELECT SUM(price - deposit) n FROM cups_orders WHERE substr(balance_paid_at, 1, 7) = ?', month)),
  };
}

const ordersFor = (status: string | null) => status && STATUSES[status]
  ? all('SELECT * FROM cups_orders WHERE status = ? ORDER BY id DESC', status)
  : all('SELECT * FROM cups_orders ORDER BY id DESC');

const links = () => all(`SELECT l.*,
    (SELECT COUNT(*) FROM cups_events e WHERE e.type = 'link_click' AND e.path = '${SHOP}/go/' || l.slug AND e.is_self = 0) clicks,
    (SELECT COUNT(*) FROM cups_orders o WHERE o.deposit_paid_at IS NOT NULL AND o.utm_campaign = l.utm_campaign AND o.utm_source = l.utm_source) paid
  FROM cups_links l ORDER BY l.id DESC`);

/** The home page's head, read back as the tags a link preview or crawler sees. */
function homeHead(media: Row[]) {
  const page = site.home(media);
  const head = page.slice(page.indexOf('<head>') + 6, page.indexOf('</head>'));
  const unescape = (s: string) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const meta: Record<string, string> = { title: unescape(head.match(/<title>(.*?)<\/title>/)?.[1] || '') };
  for (const m of head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)) meta[m[1]] = unescape(m[2]);
  const tags = head.split('\n').filter((l) => /^<(meta|link rel="(canonical|icon|apple|manifest)|script type="application\/ld)/.test(l))
    .map((l) => l.replace(/<script type="application\/ld\+json">(.*)<\/script>/s, (_, j) =>
      `<script type="application/ld+json">\n${JSON.stringify(JSON.parse(j), null, 2)}\n</script>`)).join('\n');
  return { meta, head: tags };
}

/** One admin page: its title, the menu entry it sits under, and its body. Null when there is no such page. */
export async function loadPage(path: string, url: URL): Promise<{ title: string; here: string; body: Html } | null> {
  const q = url.searchParams;
  if (path === '') {
    const [queue, ready, unpaid, m, visitorsToday, visitors7, settings] = await Promise.all([
      all("SELECT * FROM cups_orders WHERE status IN ('deposit_paid', 'printing') ORDER BY deposit_paid_at"),
      all("SELECT * FROM cups_orders WHERE status = 'ready' ORDER BY created_at"),
      one("SELECT COUNT(*) n FROM cups_orders WHERE status = 'awaiting_deposit'"),
      money(), visitorsSince(jlmMidnight()), visitorsSince(new Date(Date.now() - 7 * 864e5).toISOString()), getSettings(),
    ]);
    return { title: 'Today', here: A, body: admin.today({ queue, ready, unpaid, money: m, visitorsToday, visitors7, settings }) };
  }
  if (path === 'orders') {
    const status = STATUSES[q.get('status') || ''] ? q.get('status')! : '';
    const counts = Object.fromEntries((await all('SELECT status, COUNT(*) n FROM cups_orders GROUP BY status')).map((r) => [r.status, r.n]));
    return { title: 'Orders', here: `${A}/orders`, body: admin.ordersPage(await ordersFor(status), status, counts) };
  }
  let m = /^orders\/(\d+)$/.exec(path);
  if (m) {
    const o = await getOrderById(Number(m[1]));
    if (!o) return { title: 'Not found', here: `${A}/orders`, body: admin.notFound() };
    return { title: `${ref(o.id)}: ${o.name}`, here: `${A}/orders`, body: admin.orderDetail(o, await visitOf(o), await getSettings()) };
  }
  if (path === 'unpaid') {
    const [orders, s] = await Promise.all([all("SELECT * FROM cups_orders WHERE status = 'awaiting_deposit' ORDER BY id DESC"), getSettings()]);
    return { title: 'Unpaid deposits', here: `${A}/unpaid`, body: admin.unpaidPage(orders, s) };
  }
  if (path === 'revenue') {
    const months: Record<string, Row> = {};
    for (const r of await all('SELECT substr(deposit_paid_at, 1, 7) m, SUM(deposit) d, COUNT(*) c FROM cups_orders WHERE deposit_paid_at IS NOT NULL GROUP BY m'))
      months[r.m] = { month: r.m, deposits: r.d, balances: 0, orders: r.c };
    for (const r of await all('SELECT substr(balance_paid_at, 1, 7) m, SUM(price - deposit) b FROM cups_orders WHERE balance_paid_at IS NOT NULL GROUP BY m'))
      months[r.m] = { month: r.m, deposits: 0, orders: 0, ...months[r.m], balances: r.b };
    const deposits = await one('SELECT SUM(deposit) n FROM cups_orders WHERE deposit_paid_at IS NOT NULL');
    const balances = await one('SELECT SUM(price - deposit) n FROM cups_orders WHERE balance_paid_at IS NOT NULL');
    return { title: 'Revenue', here: `${A}/revenue`, body: admin.revenuePage({
      deposits, balances, collected: deposits + balances,
      outstanding: (await money()).outstanding,
      paidOrders: await one("SELECT COUNT(*) n FROM cups_orders WHERE deposit_paid_at IS NOT NULL AND status != 'cancelled'"),
      booked: await one("SELECT SUM(price) n FROM cups_orders WHERE deposit_paid_at IS NOT NULL AND status != 'cancelled'"),
      months: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)),
      byOption: await all("SELECT CASE option WHEN 'custom' THEN '₪' || price || ' custom' ELSE '₪' || price || ' pasuk' END label, COUNT(*) n FROM cups_orders WHERE deposit_paid_at IS NOT NULL GROUP BY option ORDER BY n DESC"),
      byMethod: await all(`SELECT label, SUM(n) n FROM (
          SELECT COALESCE(deposit_method, 'Not recorded') label, deposit n FROM cups_orders WHERE deposit_paid_at IS NOT NULL
          UNION ALL SELECT balance_method, price - deposit FROM cups_orders WHERE balance_paid_at IS NOT NULL) GROUP BY label ORDER BY n DESC`),
    }) };
  }
  if (path === 'analytics') {
    const range = admin.RANGES.some(([k]) => k === q.get('range')) ? q.get('range')! : '30';
    const since = range === 'all' ? '0000' : range === '1' ? jlmMidnight() : new Date(Date.now() - Number(range) * 864e5).toISOString();
    return { title: 'Analytics', here: `${A}/analytics`, body: admin.analyticsPage(await report(since), range) };
  }
  if (path === 'links') {
    const form = { label: q.get('label') || '', utm_source: q.get('utm_source') || '', utm_medium: q.get('utm_medium') || '', utm_campaign: q.get('utm_campaign') || '' };
    return { title: 'Links', here: `${A}/links`, body: admin.linksPage(await links(), form) };
  }
  if (path === 'photos') {
    await clearStale();
    return { title: 'Photos', here: `${A}/photos`, body: admin.photosPage(await listMedia(true)) };
  }
  if (path === 'sharing') return { title: 'Sharing', here: `${A}/sharing`, body: admin.sharingPage(homeHead(await listMedia())) };
  if (path === 'settings') return { title: 'Settings', here: `${A}/settings`, body: admin.settingsPage(await getSettings()) };
  if (path === 'audit') return { title: 'Audit log', here: `${A}/audit`, body: admin.auditPage(await all('SELECT * FROM cups_audit ORDER BY id DESC LIMIT 300')) };
  return null;
}

const back = (path: string, msg: string, bad = false) =>
  new Response(null, { status: 303, headers: { Location: `${path}${path.includes('?') ? '&' : '?'}${bad ? 'err' : 'ok'}=${encodeURIComponent(msg)}` } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const backTo = (form: Record<string, string>, fallback: string) => (form.back?.startsWith(A) ? form.back : fallback);

/** Downloads: the orders CSV and link QR codes. */
export async function download(path: string, url: URL): Promise<Response | null> {
  if (path === 'orders.csv') {
    const cols = ['id', 'created_at', 'status', 'option', 'price', 'deposit', 'deposit_method', 'deposit_paid_at', 'balance_method', 'balance_paid_at',
      'pasuk_text', 'pasuk_source', 'custom_line', 'color', 'name', 'phone', 'email', 'notes', 'utm_campaign', 'referrer'];
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = (await ordersFor(url.searchParams.get('status'))).map((o) => cols.map((c) => q(c === 'id' ? ref(o.id) : o[c])).join(','));
    await audit('admin', 'downloaded orders CSV', `${rows.length} orders`);
    return new Response('﻿' + [cols.join(','), ...rows].join('\n'), { headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="cup-orders-${new Date().toISOString().slice(0, 10)}.csv"`,
    } });
  }
  const m = /^links\/(\d+)\/qr\.(svg|png)$/.exec(path);
  if (m) {
    const l = await get('SELECT * FROM cups_links WHERE id = ?', Number(m[1]));
    if (!l) return null;
    const target = `${SHOP_URL}/go/${l.slug}`;
    const opts = { margin: 2, scale: 12, errorCorrectionLevel: 'M' as const };
    return m[2] === 'svg'
      ? new Response(await QRCode.toString(target, { ...opts, type: 'svg' }), { headers: { 'Content-Type': 'image/svg+xml' } })
      : new Response(new Uint8Array(await QRCode.toBuffer(target, { ...opts, type: 'png' })), { headers: { 'Content-Type': 'image/png' } });
  }
  return null;
}

/** Every admin form and the photo upload. */
export async function action(path: string, request: Request): Promise<Response | null> {
  // Photo and video uploads: start, send each part, then finish.
  if (path === 'media/start') {
    try {
      const b = await request.json();
      const m = await startMedia({ name: String(b.name || ''), kind: String(b.kind || ''), size: Number(b.size), caption: b.caption });
      return json({ id: m.id, file: m.file });
    } catch (e) { return json({ error: (e as Error).message }, 400); }
  }
  let m = /^media\/(\d+)\/part\/(\d+)$/.exec(path);
  if (m) {
    try {
      await addPart(Number(m[1]), Number(m[2]), new Uint8Array(await request.arrayBuffer()));
      return json({ ok: true });
    } catch (e) { return json({ error: (e as Error).message }, 400); }
  }
  m = /^media\/(\d+)\/done$/.exec(path);
  if (m) {
    try {
      const b = await request.json().catch(() => ({}));
      const done = await finishMedia(Number(m[1]), b.poster ? Number(b.poster) : undefined);
      if (done.kind !== 'poster') await audit('admin', 'media added', done.file);
      return json({ ok: true });
    } catch (e) { return json({ error: (e as Error).message }, 400); }
  }

  const form = Object.fromEntries([...(await request.formData()).entries()].map(([k, v]) => [k, String(v)]));

  m = /^orders\/(\d+)\/delete$/.exec(path);
  if (m) {
    const o = await getOrderById(Number(m[1]));
    if (!o) return back(`${A}/orders`, 'No such order.', true);
    await run('DELETE FROM cups_events WHERE order_id = ?', o.id);
    await run('DELETE FROM cups_orders WHERE id = ?', o.id);
    await audit('admin', 'order deleted', `${ref(o.id)} ${o.name} ₪${o.price}`);
    return back(`${A}/orders`, `${ref(o.id)} deleted.`);
  }

  m = /^orders\/(\d+)\/(status|deposit|balance|note)$/.exec(path);
  if (m) {
    const o = await getOrderById(Number(m[1]));
    const here = `${A}/orders/${m[1]}`;
    if (!o) return back(`${A}/orders`, 'No such order.', true);
    if (m[2] === 'status') {
      const to = form.status;
      if (!STATUSES[to]) return back(backTo(form, here), "That didn't work.", true);
      if (o.status === 'awaiting_deposit' && !['awaiting_deposit', 'cancelled'].includes(to)) await markDeposit(o, config.deposit_methods[0]);
      await run('UPDATE cups_orders SET status = ? WHERE id = ?', to, o.id);
      await audit('admin', 'status', `${ref(o.id)}: ${STATUSES[o.status]} to ${STATUSES[to]}`);
      return back(backTo(form, here), `${ref(o.id)}: ${STATUSES[to]}`);
    }
    if (m[2] === 'deposit') {
      if (form.undo) {
        await undoDeposit(o);
        await audit('admin', 'deposit undone', ref(o.id));
        return back(backTo(form, here), 'Deposit marked unpaid.');
      }
      const method = config.balance_methods.includes(form.method) ? form.method : config.deposit_methods[0];
      await markDeposit(o, method);
      await audit('admin', 'deposit paid', `${ref(o.id)} ₪${o.deposit} by ${method}`);
      return back(backTo(form, here), `Deposit of ₪${o.deposit} recorded, by ${method}.`);
    }
    if (m[2] === 'balance') {
      if (form.undo) {
        await run('UPDATE cups_orders SET balance_method = NULL, balance_paid_at = NULL WHERE id = ?', o.id);
        await audit('admin', 'balance undone', ref(o.id));
        return back(here, 'Balance marked unpaid.');
      }
      const method = config.balance_methods.includes(form.method) ? form.method : config.balance_methods[0];
      await run('UPDATE cups_orders SET balance_method = ?, balance_paid_at = ? WHERE id = ?', method, now(), o.id);
      await audit('admin', 'balance paid', `${ref(o.id)} ₪${o.price - o.deposit} by ${method}`);
      return back(here, `Balance of ₪${o.price - o.deposit} recorded, by ${method}.`);
    }
    await run('UPDATE cups_orders SET admin_note = ? WHERE id = ?', String(form.note || '').slice(0, 2000), o.id);
    return back(here, 'Note saved.');
  }

  if (path === 'links') {
    const norm = (v: unknown) => String(v || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    const f = { label: String(form.label || '').trim().slice(0, 80), utm_source: norm(form.utm_source), utm_medium: norm(form.utm_medium), utm_campaign: norm(form.utm_campaign) };
    const target = admin.LINK_TARGETS.includes(form.target) ? form.target : '/';
    const retry = `${A}/links?${new URLSearchParams(f)}`;
    if (!f.label || !f.utm_source || !f.utm_medium || !f.utm_campaign) return back(retry, 'Fill in all four fields.', true);
    if (await get('SELECT 1 FROM cups_links WHERE utm_source = ? AND utm_medium = ? AND utm_campaign = ? AND target = ?', f.utm_source, f.utm_medium, f.utm_campaign, target))
      return back(retry, "There's already a link with these tags.", true);
    let slug = f.utm_campaign.slice(0, 24);
    for (let i = 2; await get('SELECT 1 FROM cups_links WHERE slug = ?', slug); i++) slug = `${f.utm_campaign.slice(0, 20)}-${i}`;
    await run('INSERT INTO cups_links (slug, label, utm_source, utm_medium, utm_campaign, target, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      slug, f.label, f.utm_source, f.utm_medium, f.utm_campaign, target, now());
    await audit('admin', 'link made', `${SHOP}/go/${slug}`);
    return back(`${A}/links`, `Made ${SHOP_URL}/go/${slug}`);
  }
  m = /^links\/(\d+)\/delete$/.exec(path);
  if (m) {
    const l = await get('SELECT * FROM cups_links WHERE id = ?', Number(m[1]));
    if (l) { await run('DELETE FROM cups_links WHERE id = ?', l.id); await audit('admin', 'link removed', `${SHOP}/go/${l.slug}`); }
    return back(`${A}/links`, 'Link removed.');
  }

  m = /^media\/(\d+)$/.exec(path);
  if (m) {
    const id = Number(m[1]);
    const act = form.do;
    if (act === 'caption') await run('UPDATE cups_media SET caption = ? WHERE id = ?', String(form.caption || '').slice(0, 200) || null, id);
    else if (act === 'up' || act === 'down') await moveMedia(id, act);
    else if (act === 'hide' || act === 'show') await run('UPDATE cups_media SET hidden = ? WHERE id = ?', act === 'hide' ? 1 : 0, id);
    else if (act === 'remove') { const r = await removeMedia(id); if (r) await audit('admin', 'media deleted', r.file); }
    return back(`${A}/photos`, act === 'remove' ? 'Deleted.' : act === 'caption' ? 'Caption saved.' : 'Saved.');
  }

  if (path === 'settings') {
    const saved: string[] = [];
    for (const method of config.deposit_methods) {
      const key = `pay_link_${method.toLowerCase()}`;
      const v = String(form[key] || '').trim().slice(0, 300);
      if (v && !/^https:\/\/\S+$/.test(v)) return back(`${A}/settings`, `The ${method} link has to start with https://.`, true);
      await setSetting(key, v);
      saved.push(`${method} ${v ? 'link saved' : 'link cleared'}`);
    }
    const address = String(form.pickup_address || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    await setSetting('pickup_address', address);
    saved.push(address ? `pickup at ${address}` : 'no pickup address');
    await audit('admin', 'settings saved', saved.join(', '));
    return back(`${A}/settings`, `Saved: ${saved.join(', ')}.`);
  }
  return null;
}
