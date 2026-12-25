import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s: string) => createHash('sha256').update(s).digest();

/** True when the request carries the CUPS_FEED_TOKEN bearer token, which the notifier's feeds share. */
export function hasFeedToken(request: Request) {
  const token = process.env.CUPS_FEED_TOKEN || '';
  const given = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  return token.length >= 32 && timingSafeEqual(digest(given), digest(token));
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
