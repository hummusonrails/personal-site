import type { APIRoute } from 'astro';
import { isAuthenticated } from '../../lib/auth';
import { page, SHOP } from '../../lib/cups/html';
import { get, audit, ref, getSettings } from '../../lib/cups/db';
import { config, checkForm, saveOrder, getOrder, recentFrom } from '../../lib/cups/orders';
import { record, visitorOf } from '../../lib/cups/analytics';
import { listMedia, serveMedia } from '../../lib/cups/media';
import * as site from '../../lib/cups/site';

export const prerender = false;

const html = (body: string, status = 200) => page(body, status, { 'Referrer-Policy': 'strict-origin-when-cross-origin' });
const notFound = () => html(site.notFound(), 404);
/** The pickup spot from Settings; it shows on the shop's pages. */
const pickup = async () => (await getSettings()).pickup_address;

// The shop at /cups: the home page, the order form, a buyer's order page, tracked short links, photos and the visit beacon.
export const GET: APIRoute = async ({ params, url, request }) => {
  const path = (params.path || '').replace(/\/+$/, '');
  const self = isAuthenticated(request);

  if (!path) return html(site.home(await listMedia(), await pickup()));

  if (path === 'order') {
    const q = url.searchParams;
    const custom = q.get('option') === 'custom';
    const values: Record<string, string> = { option: custom ? 'custom' : 'standard' };
    const pasuk = q.get('pasuk') || '';
    if (config.pesukim.some((p) => p.id === pasuk) || (custom && pasuk === 'other')) values.pasuk_id = pasuk;
    const color = q.get('color') || '';
    if (custom && config.colors.some((c) => c.id === color)) values.color = color;
    return html(site.orderForm(values, {}, await pickup()));
  }

  let m = /^order\/([A-Za-z0-9_-]{10,40})$/.exec(path);
  if (m) {
    const o = await getOrder(m[1]);
    if (!o) return notFound();
    return page(site.orderStatus(o, await pickup()), 200, {
      'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer',
    });
  }

  m = /^go\/([a-z0-9-]{1,40})$/.exec(path);
  if (m) {
    const l = await get('SELECT * FROM cups_links WHERE slug = ?', m[1]);
    if (!l) return Response.redirect(new URL(SHOP, url), 302);
    await record(request, 'link_click', { path: `${SHOP}/go/${l.slug}`, utm_source: l.utm_source, utm_medium: l.utm_medium,
      utm_campaign: l.utm_campaign, referrer: request.headers.get('referer') }, self);
    const to = new URL(SHOP + (l.target === '/' ? '' : l.target), url);
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) to.searchParams.set(k, l[k]);
    return new Response(null, { status: 302, headers: { Location: to.pathname + to.search, 'Cache-Control': 'no-store' } });
  }

  m = /^media\/([a-z0-9-]+\.(?:jpg|mp4|webm))$/.exec(path);
  if (m) return serveMedia(m[1], request);

  return notFound();
};

export const POST: APIRoute = async ({ params, request }) => {
  const path = (params.path || '').replace(/\/+$/, '');
  const self = isAuthenticated(request);

  // Visit counting beacon.
  if (path === 't') {
    try {
      const text = await request.text();
      if (text.length < 2000) {
        const d = JSON.parse(text || '{}');
        if (String(d.path || '').startsWith(SHOP)) await record(request, d.type, d, self);
      }
    } catch { /* a malformed beacon is dropped */ }
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }

  if (path !== 'order') return notFound();
  const body = Object.fromEntries([...(await request.formData()).entries()].map(([k, v]) => [k, String(v)]));
  const visitor = visitorOf(request);
  if ((await recentFrom(visitor)) >= 10)
    return html(site.orderForm(body, { name: 'Too many orders from here in the last hour. Text me instead.' }, await pickup()), 429);
  const { order, errors, values } = checkForm(body);
  if (!order) return html(site.orderForm(values, errors, await pickup()), 422);
  const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return null; } };
  const saved = await saveOrder(order, {
    visitor,
    utm_source: body.utm_source?.slice(0, 60) || null, utm_medium: body.utm_medium?.slice(0, 60) || null,
    utm_campaign: body.utm_campaign?.slice(0, 60) || null, referrer: host(body.first_referrer || ''),
  });
  await record(request, 'order_submitted', { path: `${SHOP}/order`, order_id: saved.id, utm_campaign: saved.utm_campaign,
    utm_source: saved.utm_source, utm_medium: saved.utm_medium }, self);
  await audit('customer', 'order placed', `${ref(saved.id)} ${saved.name} ₪${saved.price}`);
  return new Response(null, { status: 303, headers: { Location: `${SHOP}/order/${saved.token}` } });
};
