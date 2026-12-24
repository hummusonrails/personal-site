// shared answers for the admin routes that read from google
import type { APIRoute } from 'astro';
import { isAuthenticated } from '../auth';
import { GoogleError, NotConfigured } from './client';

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

/** wraps a route so only signed-in admins reach it and failures answer as json */
export const adminRoute = (handler: APIRoute): APIRoute => async (context) => {
  // checked here as well as in the middleware
  if (!isAuthenticated(context.request)) return json(401, { error: 'Unauthorized' });
  try {
    return await handler(context);
  } catch (err) {
    const body = failure(err);
    return json(STATUS[body.code], body);
  }
};
