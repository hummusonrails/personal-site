// First-party visit counting for the cup shop, with no cookies: a visitor is the site's daily-rotating hash of the
// address and the browser, so it changes every day and no address is stored. Bots and Ben's own visits while signed
// in to the admin are left out of every report.
import { visitorId } from '../analytics/collect';
import { all, one, run, now, type Row } from './db';

const BOT = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|python|curl|wget|httpclient|axios|node-fetch|lighthouse|facebookexternalhit|whatsapp|telegram/i;
export const isBot = (ua: string) => !ua || ua.length < 20 || BOT.test(ua);

const ipOf = (h: Headers) => (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || '';
export const visitorOf = (request: Request) =>
  visitorId(import.meta.env.ANALYTICS_SALT || process.env.ANALYTICS_SALT || 'local', ipOf(request.headers),
    request.headers.get('user-agent') || '', new Date());

const device = (ua: string) => (/ipad|tablet/i.test(ua) ? 'Tablet' : /mobi|iphone|android/i.test(ua) ? 'Phone' : 'Computer');
const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
const cut = (v: unknown) => (v ? String(v).toLowerCase().slice(0, 60) : null);

export const TYPES = ['pageview', 'order_form', 'form_started', 'order_submitted', 'deposit_paid', 'link_click'];

/** Record one event. `self` marks Ben's own browser. */
export async function record(request: Request, type: string, data: Row = {}, self = false) {
  const ua = request.headers.get('user-agent') || '';
  if (isBot(ua) || !TYPES.includes(type)) return;
  const ref = host(data.referrer || '');
  const own = new URL(request.url).host.replace(/^www\./, '');
  await run(`INSERT INTO cups_events (ts, type, path, visitor, session, referrer, utm_source, utm_medium, utm_campaign, device,
      lang, order_id, is_self) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    now(), type, String(data.path || '').slice(0, 200), visitorOf(request), String(data.session || '').slice(0, 40),
    ref && ref !== own ? ref : null, cut(data.utm_source), cut(data.utm_medium), cut(data.utm_campaign), device(ua),
    String(request.headers.get('accept-language') || '').slice(0, 2).toLowerCase() || null, data.order_id || null, self ? 1 : 0);
}

const SEARCH = /google|bing|duckduckgo|yahoo|yandex|ecosia|brave/;
const SOCIAL = /facebook|instagram|whatsapp|t\.co|twitter|x\.com|linkedin|tiktok|youtube|reddit|telegram|threads/;
export function channel(e: Row) {
  if (e.utm_medium || e.utm_source) return e.utm_medium === 'email' ? 'Email' : /cpc|paid|ads?/.test(e.utm_medium || '') ? 'Paid' : 'Campaign';
  if (!e.referrer) return 'Direct';
  if (SEARCH.test(e.referrer)) return 'Search';
  if (SOCIAL.test(e.referrer)) return 'Social';
  return 'Referral';
}

/** Midnight today in Jerusalem, as an ISO time. */
export function jlmMidnight() {
  const d = new Date();
  const local = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }));
  return new Date(d.getTime() - (local.getHours() * 3600 + local.getMinutes() * 60 + local.getSeconds()) * 1000 - local.getMilliseconds()).toISOString();
}

export const visitorsSince = (iso: string) =>
  one("SELECT COUNT(DISTINCT visitor) n FROM cups_events WHERE type = 'pageview' AND is_self = 0 AND ts >= ?", iso);

/** Everything the analytics page shows, for events since `since` (ISO). */
export async function report(since: string) {
  const real = 'ts >= ? AND is_self = 0';
  const q = (sql: string) => all(sql, since);
  const count = (type: string) => one(`SELECT COUNT(DISTINCT visitor) n FROM cups_events WHERE ${real} AND type = ?`, since, type);
  const [visitors, pageviews, formOpened, formStarted, submitted, paidVisitors] = await Promise.all([
    count('pageview'), one(`SELECT COUNT(*) n FROM cups_events WHERE ${real} AND type = 'pageview'`, since),
    count('order_form'), count('form_started'), count('order_submitted'), count('deposit_paid'),
  ]);
  const funnel: [string, number][] = [
    ['Visited the site', visitors],
    ['Opened the order form', formOpened],
    ['Started filling it in', formStarted],
    ['Sent the order', submitted],
    ['Paid the deposit', paidVisitors],
  ];
  // SQLite takes the bare columns from the row that holds MIN(ts): each visitor's first page view.
  const [byDay, firstHits, paidRows, orders, paid, live, referrers, campaigns, pages, devices, langs, pesukim, recent] = await Promise.all([
    q(`SELECT substr(ts, 1, 10) day, COUNT(DISTINCT visitor) visitors, COUNT(*) views FROM cups_events
        WHERE ${real} AND type = 'pageview' GROUP BY day ORDER BY day`),
    q(`SELECT visitor, referrer, utm_source, utm_medium, utm_campaign, MIN(ts) first FROM cups_events
        WHERE ${real} AND type = 'pageview' GROUP BY visitor`),
    q(`SELECT utm_campaign c, COUNT(*) n, SUM(price) value FROM cups_orders
        WHERE deposit_paid_at >= ? AND utm_campaign IS NOT NULL GROUP BY utm_campaign`),
    one('SELECT COUNT(*) n FROM cups_orders WHERE created_at >= ?', since),
    one('SELECT COUNT(*) n FROM cups_orders WHERE deposit_paid_at >= ?', since),
    one('SELECT COUNT(DISTINCT visitor) n FROM cups_events WHERE is_self = 0 AND ts >= ?', new Date(Date.now() - 5 * 60 * 1000).toISOString()),
    q(`SELECT referrer label, COUNT(DISTINCT visitor) n FROM cups_events WHERE ${real} AND type = 'pageview'
        AND referrer IS NOT NULL GROUP BY referrer ORDER BY n DESC LIMIT 12`),
    q(`SELECT utm_campaign campaign, utm_source source, utm_medium medium, COUNT(DISTINCT visitor) visitors
        FROM cups_events WHERE ${real} AND type = 'pageview' AND utm_campaign IS NOT NULL
        GROUP BY utm_campaign, utm_source, utm_medium ORDER BY visitors DESC LIMIT 20`),
    q(`SELECT path label, COUNT(*) n FROM cups_events WHERE ${real} AND type = 'pageview'
        GROUP BY path ORDER BY n DESC LIMIT 12`),
    q(`SELECT device label, COUNT(DISTINCT visitor) n FROM cups_events WHERE ${real} AND type = 'pageview'
        GROUP BY device ORDER BY n DESC`),
    q(`SELECT COALESCE(lang, '?') label, COUNT(DISTINCT visitor) n FROM cups_events WHERE ${real} AND type = 'pageview'
        GROUP BY lang ORDER BY n DESC LIMIT 8`),
    q('SELECT pasuk_text label, COUNT(*) n FROM cups_orders WHERE created_at >= ? GROUP BY pasuk_text ORDER BY n DESC'),
    q(`SELECT ts, type, path, referrer, utm_campaign, utm_source, utm_medium, device FROM cups_events WHERE ${real}
        ORDER BY id DESC LIMIT 25`),
  ]);
  const paidBy = Object.fromEntries(paidRows.map((r) => [r.c, r]));
  const channels: Record<string, number> = {};
  for (const e of firstHits) channels[channel(e)] = (channels[channel(e)] || 0) + 1;
  return {
    visitors, pageviews, funnel, byDay, orders, paid, live, referrers, pages, devices, langs, pesukim, recent,
    channels: Object.entries(channels).sort((a, b) => b[1] - a[1]),
    campaigns: campaigns.map((c) => ({ ...c, paid: paidBy[c.campaign]?.n || 0, value: paidBy[c.campaign]?.value || 0 })),
  };
}

/** The events a buyer's visit left before the deposit, for the order page. */
export const visitOf = async (o: Row) => o.visitor
  ? (await all('SELECT ts, type, path FROM cups_events WHERE visitor = ? AND ts <= ? ORDER BY id DESC LIMIT 30', o.visitor, o.deposit_paid_at || now())).reverse()
  : [];
