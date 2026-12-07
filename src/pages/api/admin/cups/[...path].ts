import type { APIRoute } from 'astro';
import { action, download } from '../../../../lib/cups/admin-routes';

export const prerender = false;

const notFound = () => new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });

// The cup admin's downloads (orders CSV, QR codes) and form posts. The middleware has already checked the session.
export const GET: APIRoute = async ({ params, url }) => (await download(params.path || '', url)) || notFound();
export const POST: APIRoute = async ({ params, request }) => (await action(params.path || '', request)) || notFound();
