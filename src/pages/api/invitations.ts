import type { APIRoute } from 'astro';
import { hasFeedToken, json } from '@/lib/feed-token';
import { subjectTitle } from '@/data/speaking';
import { after } from '@/lib/invitations';

export const prerender = false;

/**
 * Speaking invitations sent after a given one, oldest first, for a notifier that polls for new ones.
 * GET /api/invitations?after=<id> with `Authorization: Bearer <CUPS_FEED_TOKEN>`.
 */
export const GET: APIRoute = async ({ request, url }) => {
  if (!hasFeedToken(request)) return json({ error: 'Not allowed' }, 401);
  const rows = await after(Math.max(0, Math.floor(Number(url.searchParams.get('after')) || 0)));
  return json({
    invitations: rows.map(({ id, created_at, event, date, city, format, talk, audience, name, email, notes }) => ({
      id, created_at, event, date, city, format, talk: subjectTitle(talk), audience, name, email, notes,
      admin_url: new URL('/admin/invitations', url).href,
    })),
  });
};
