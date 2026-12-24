// date ranges in whole calendar days with both ends included

/** range keys the admin offers with their length in days */
export const PRESETS: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 };
const MAX_DAYS = 1100;

export interface DayRange {
  from: string;
  to: string;
  /** the same number of days directly before from */
  prevFrom: string;
  prevTo: string;
  days: number;
}

const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);

export const addDays = (day: string, n: number) => new Date(ms(day) + n * 86400_000).toISOString().slice(0, 10);

/** days from one day to another with both included */
export const span = (from: string, to: string) => Math.round((ms(to) - ms(from)) / 86400_000) + 1;

/** the calendar day it is now in a time zone */
export const today = (tz: string, now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const isDay = (v: string | null): v is string =>
  !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(ms(v)) && addDays(v, 0) === v;

const range = (from: string, to: string): DayRange => {
  const days = span(from, to);
  return { from, to, prevFrom: addDays(from, -days), prevTo: addDays(from, -1), days };
};

/** presets end on end while a custom range may run up to latest and null means a bad range */
export function readRange(p: URLSearchParams, end: string, latest = end): DayRange | null {
  const key = p.get('range') || '30d';
  if (key !== 'custom') {
    return Object.hasOwn(PRESETS, key) ? range(addDays(end, 1 - PRESETS[key]), end) : null;
  }
  const from = p.get('from');
  let to = p.get('to');
  if (!isDay(from) || !isDay(to)) return null;
  if (to > latest) to = latest;
  return from > to || span(from, to) > MAX_DAYS ? null : range(from, to);
}
