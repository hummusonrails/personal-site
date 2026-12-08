// Server-rendered HTML helpers for the cup shop at /cups and its admin.
import { SITE_METADATA } from '../../consts.js';

export type Html = { __raw: true; s: string; toString(): string };

export const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const part = (v: any): string => (v?.__raw ? v.s : esc(v));

/** Tagged template that escapes every value unless it was made with html`` or raw(). */
export function html(strings: TemplateStringsArray, ...values: unknown[]): Html {
  let out = strings[0];
  values.forEach((v, i) => {
    out += Array.isArray(v) ? v.map(part).join('') : part(v);
    out += strings[i + 1];
  });
  return { __raw: true, s: out, toString: () => out };
}
export const raw = (s: unknown): Html => ({ __raw: true, s: String(s), toString: () => String(s) });

/** Where the shop lives on the public site: canonical links, share images and order links are built on it. */
export const SHOP = '/cups';
export const SHOP_URL = `${SITE_METADATA.siteUrl}${SHOP}`;

/** A file in public/cups, stamped with the deploy so browsers fetch it again after a change. */
const VERSION = (process.env.VERCEL_GIT_COMMIT_SHA || Date.now().toString(36)).slice(0, 10);
export const asset = (path: string) => `${SHOP}${path}?v=${VERSION}`;

export const shekel = (n: unknown) => '₪' + Number(n || 0).toLocaleString('en-US');
export const jlm = (iso: unknown, withTime = true) =>
  iso ? new Date(String(iso)).toLocaleString('en-US', { timeZone: 'Asia/Jerusalem', month: 'short', day: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : { year: 'numeric' }) } as Intl.DateTimeFormatOptions) : '';

export const page = (body: string, status = 200, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers } });
