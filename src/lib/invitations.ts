// Speaking invitations from the form at /invite, in the site's Turso database. The table is created on first use.
import type { InArgs } from '@libsql/client';
import { analyticsDb } from './analytics/db';
import { subjectTitle } from '@/data/speaking';
import { SITE_METADATA } from '@/consts';

export const FORMATS = ['Talk', 'Keynote', 'Workshop', 'Panel', 'Podcast or interview'];

/** Every field of the form with the most characters it keeps. */
const FIELDS = { event: 200, date: 80, city: 120, format: 40, talk: 40, audience: 200, name: 100, email: 200, notes: 3000 };
export type Values = Record<keyof typeof FIELDS, string>;
export type Errors = Partial<Values>;
export interface Invitation extends Values { id: number; created_at: string; spam: number }

/** The form's values as they are saved: trimmed, cut to length and limited to the choices on offer. */
export function readForm(input: { get(name: string): unknown }): Values {
  const values = Object.fromEntries(Object.entries(FIELDS).map(([name, max]) =>
    [name, String(input.get(name) ?? '').trim().slice(0, max)])) as Values;
  if (!FORMATS.includes(values.format)) values.format = FORMATS[0];
  if (!subjectTitle(values.talk)) values.talk = '';
  return values;
}

export function check(values: Values): Errors {
  const errors: Errors = {};
  if (!values.event) errors.event = 'Tell me which event this is for.';
  if (!values.date) errors.date = 'A month is enough if the date isn’t set.';
  if (!values.city) errors.city = 'Add the city, or write “online”.';
  if (!values.name) errors.name = 'Add your name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) errors.email = 'Add an email address I can reply to.';
  return errors;
}

/** The same invitation as an email, for when it can't be saved here. */
export function asEmail(values: Values): string {
  const body = [
    `Event: ${values.event}`, `Date: ${values.date}`, `City: ${values.city}`, `Format: ${values.format}`,
    values.talk && `Topic: ${subjectTitle(values.talk)}`, values.audience && `Audience: ${values.audience}`,
    values.notes && `\n${values.notes}`, `\n${values.name}\n${values.email}`,
  ].filter(Boolean).join('\n');
  return `mailto:${SITE_METADATA.email}?subject=${encodeURIComponent(`Speaking invitation: ${values.event}`)}&body=${encodeURIComponent(body)}`;
}

let ready: Promise<unknown> | null = null;

async function query(sql: string, args: unknown[] = []) {
  const db = analyticsDb();
  if (!db) throw new Error('ANALYTICS_DATABASE_URL is not set');
  ready ??= db.execute(`CREATE TABLE IF NOT EXISTS speaking_invitations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    ${Object.keys(FIELDS).map((name) => `${name} TEXT NOT NULL`).join(', ')},
    visitor TEXT NOT NULL,
    spam INTEGER NOT NULL DEFAULT 0
  )`).catch((err) => { ready = null; throw err; });
  await ready;
  return (await db.execute({ sql, args: args as InArgs })).rows;
}

const hourAgo = () => new Date(Date.now() - 3600_000).toISOString();

/** How many invitations a visitor sent in the last hour. */
export async function recentFrom(visitor: string): Promise<number> {
  const rows = await query('SELECT COUNT(*) AS n FROM speaking_invitations WHERE visitor = ? AND created_at > ?', [visitor, hourAgo()]);
  return Number(rows[0].n);
}

/** Saves an invitation. A second press of the button within the hour saves nothing new. */
export async function save(values: Values, visitor: string, spam: boolean) {
  const names = Object.keys(FIELDS) as (keyof Values)[];
  const given = names.map((name) => values[name]);
  await query(
    `INSERT INTO speaking_invitations (created_at, ${names.join(', ')}, visitor, spam)
     SELECT ?, ${names.map(() => '?').join(', ')}, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM speaking_invitations WHERE ${names.map((name) => `${name} = ?`).join(' AND ')} AND created_at > ?)`,
    [new Date().toISOString(), ...given, visitor, spam ? 1 : 0, ...given, hourAgo()]);
}

/** The newest invitations, for the admin. */
export const latest = async () =>
  await query('SELECT * FROM speaking_invitations ORDER BY id DESC LIMIT 200') as unknown as Invitation[];

/** Invitations after a given one, oldest first and without spam, for a notifier that polls. */
export const after = async (id: number) =>
  await query('SELECT * FROM speaking_invitations WHERE id > ? AND spam = 0 ORDER BY id LIMIT 50', [id]) as unknown as Invitation[];
