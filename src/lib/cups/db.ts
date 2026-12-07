// The cup shop's tables, in the site's Turso database next to the analytics tables. Created on first use.
import type { InArgs } from '@libsql/client';
import { analyticsDb } from '../analytics/db';

export type Row = Record<string, any>;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS cups_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT UNIQUE NOT NULL,
    created_at TEXT NOT NULL,
    option TEXT NOT NULL,
    price INTEGER NOT NULL,
    deposit INTEGER NOT NULL,
    pasuk_id TEXT,
    pasuk_text TEXT NOT NULL,
    pasuk_source TEXT,
    custom_line TEXT,
    color TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'awaiting_deposit',
    deposit_method TEXT,
    deposit_paid_at TEXT,
    balance_method TEXT,
    balance_paid_at TEXT,
    admin_note TEXT,
    visitor TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    referrer TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS cups_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    type TEXT NOT NULL,
    path TEXT,
    visitor TEXT,
    session TEXT,
    referrer TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    device TEXT,
    lang TEXT,
    order_id INTEGER,
    is_self INTEGER NOT NULL DEFAULT 0
  )`,
  'CREATE INDEX IF NOT EXISTS cups_events_ts ON cups_events (ts)',
  'CREATE INDEX IF NOT EXISTS cups_events_type_ts ON cups_events (type, ts)',
  'CREATE TABLE IF NOT EXISTS cups_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
  `CREATE TABLE IF NOT EXISTS cups_media (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file TEXT UNIQUE NOT NULL,
    kind TEXT NOT NULL,
    type TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    poster TEXT,
    caption TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    complete INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS cups_media_parts (
    media_id INTEGER NOT NULL,
    n INTEGER NOT NULL,
    bytes BLOB NOT NULL,
    PRIMARY KEY (media_id, n)
  )`,
  `CREATE TABLE IF NOT EXISTS cups_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    label TEXT NOT NULL,
    utm_source TEXT NOT NULL,
    utm_medium TEXT NOT NULL,
    utm_campaign TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '/',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS cups_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT
  )`,
];

let ready: Promise<unknown> | null = null;

function client() {
  const db = analyticsDb();
  if (!db) throw new Error('ANALYTICS_DATABASE_URL is not set');
  ready ??= db.batch(SCHEMA, 'write').catch((err) => { ready = null; throw err; });
  return db;
}

export async function all(sql: string, ...args: unknown[]): Promise<Row[]> {
  const db = client();
  await ready;
  return (await db.execute({ sql, args: args as InArgs })).rows as unknown as Row[];
}
export const get = async (sql: string, ...args: unknown[]): Promise<Row | undefined> => (await all(sql, ...args))[0];
export async function run(sql: string, ...args: unknown[]) {
  const db = client();
  await ready;
  return db.execute({ sql, args: args as InArgs });
}
/** One number from a query whose only column is n. */
export const one = async (sql: string, ...args: unknown[]): Promise<number> => Number((await get(sql, ...args))?.n || 0);

export const now = () => new Date().toISOString();
export const ref = (id: unknown) => 'NC-' + String(id).padStart(4, '0');

export async function audit(actor: string, action: string, detail = '') {
  await run('INSERT INTO cups_audit (ts, actor, action, detail) VALUES (?, ?, ?, ?)', now(), actor, action, detail);
}

/**
 * What the admin sets on the Settings page: the deposit links and the pickup address. A deposit link left empty there
 * falls back to the CUPS_PAY_LINK_BIT or CUPS_PAY_LINK_PAYBOX environment variable.
 */
export type Settings = { pay_links: Record<string, string>; pickup_address: string };
export async function getSettings(): Promise<Settings> {
  const rows = Object.fromEntries((await all('SELECT key, value FROM cups_settings')).map((r) => [r.key, r.value]));
  return {
    pay_links: {
      Bit: rows.pay_link_bit || process.env.CUPS_PAY_LINK_BIT || '',
      PayBox: rows.pay_link_paybox || process.env.CUPS_PAY_LINK_PAYBOX || '',
    },
    pickup_address: rows.pickup_address || '',
  };
}
export async function setSetting(key: string, value: string) {
  await run('INSERT INTO cups_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}
