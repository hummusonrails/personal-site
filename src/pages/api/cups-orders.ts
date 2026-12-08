import type { APIRoute } from 'astro';
import { createHash, timingSafeEqual } from 'node:crypto';
import { all, ref } from '../../lib/cups/db';
import { config, colorOf } from '../../lib/cups/orders';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const digest = (s: string) => createHash('sha256').update(s).digest();

/** True when the request carries the CUPS_FEED_TOKEN bearer token. */
function allowed(request: Request) {
  const token = process.env.CUPS_FEED_TOKEN || '';
  const given = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  return token.length >= 32 && timingSafeEqual(digest(given), digest(token));
}

/**
 * Cup orders placed after a given order id, oldest first, for a notifier that polls for new orders.
 * GET /api/cups-orders?after=<id> with `Authorization: Bearer <CUPS_FEED_TOKEN>`.
 */
export const GET: APIRoute = async ({ request, url }) => {
  if (!allowed(request)) return json({ error: 'Not allowed' }, 401);
  const after = Math.max(0, Math.floor(Number(url.searchParams.get('after')) || 0));
  const rows = await all('SELECT * FROM cups_orders WHERE id > ? ORDER BY id LIMIT 50', after);
  const latest = (await all('SELECT MAX(id) AS n FROM cups_orders'))[0]?.n || 0;
  return json({
    latest,
    orders: rows.map((o) => ({
      id: o.id,
      ref: ref(o.id),
      created_at: o.created_at,
      status: o.status,
      option: config.options[o.option as 'standard' | 'custom']?.name || o.option,
      price: o.price,
      deposit: o.deposit,
      pasuk: o.pasuk_text,
      pasuk_source: o.pasuk_source || 'Their own pasuk',
      custom_line: o.custom_line || '',
      color: colorOf(o.color).name,
      name: o.name,
      phone: o.phone,
      email: o.email,
      notes: o.notes || '',
      source: o.utm_campaign || o.utm_source || o.referrer || '',
      admin_url: new URL(`/admin/cups/orders/${o.id}`, url).href,
    })),
  });
};
