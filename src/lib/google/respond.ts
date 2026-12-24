// shared answers for the admin routes that read from google
import type { APIContext, APIRoute } from 'astro';
import { isAuthenticated } from '../auth';
import { GoogleError, NotConfigured } from './client';
import { siteOf, type GoogleSite } from './sites';

const PRIVATE = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: PRIVATE });

/** what went wrong in the shape the admin pages show */
export interface Failure {
  error: string;
  code: 'unconfigured' | 'google' | 'failed';
  /** environment variables to set */
  missing?: string[];
}

export function failure(err: unknown): Failure {
  if (err instanceof NotConfigured) return { error: err.message, code: 'unconfigured', missing: err.missing };
  if (err instanceof GoogleError) return { error: err.message, code: 'google' };
  console.error('google report failed', err);
  return { error: 'The report failed', code: 'failed' };
}

const STATUS = { unconfigured: 503, google: 502, failed: 500 };

type Handler = (context: APIContext, site: GoogleSite) => Response | Promise<Response>;

/** wraps a route so only signed-in admins reach it with the site it asks about and failures answer as json */
export const adminRoute = (handler: Handler): APIRoute => async (context) => {
  // checked here as well as in the middleware
  if (!isAuthenticated(context.request)) return json(401, { error: 'Unauthorized' });
  const site = siteOf(context.url.searchParams);
  if (!site) return json(400, { error: 'Unknown site' });
  try {
    return await handler(context, site);
  } catch (err) {
    const body = failure(err);
    return json(STATUS[body.code], body);
  }
};
