// search console numbers for a range and the period before it with ranked lists
import countries from 'i18n-iso-countries/index.js';
import type { DayRange } from './dates';
import { pagePath, pageRegex } from './paths';
import { searchAnalytics, searchTotals, type Coverage, type SearchFilter, type SearchRow, type SearchTotals } from './search-console';
import type { GoogleSite } from './sites';

const ROW_LIMIT = 5000;
/** a list keeps the rows with the most clicks and adds the most seen of the rest */
const MOST_CLICKS = 200;
const MOST_SEEN = 50;
/** longest filter expression search console accepts */
const MAX_EXPRESSION = 4096;

const DIMENSIONS = {
  query: 'query', page: 'page', country: 'country', device: 'device', appearance: 'searchAppearance',
} as const satisfies Record<string, SearchFilter['dimension']>;

export type SearchFilterKey = keyof typeof DIMENSIONS;
export type SearchFilters = Partial<Record<SearchFilterKey, string>>;
const KEYS = Object.keys(DIMENSIONS) as SearchFilterKey[];

const ACCEPTED: Record<SearchFilterKey, RegExp> = {
  query: /\S/, page: /^\//, country: /^[a-z]{3}$/, device: /^(DESKTOP|MOBILE|TABLET)$/, appearance: /^[A-Z][A-Z0-9_]*$/,
};

const filterOf = (site: GoogleSite, key: SearchFilterKey, value: string): SearchFilter => (key === 'page'
  ? { dimension: 'page', operator: 'includingRegex', expression: pageRegex(site, value) }
  : { dimension: DIMENSIONS[key], operator: 'equals', expression: value });

/** filters from the query string and null when a value cannot be one */
export function readFilters(site: GoogleSite, p: URLSearchParams): SearchFilters | null {
  const filters: SearchFilters = {};
  for (const key of KEYS) {
    const raw = p.get(key);
    if (!raw) continue;
    const value = key === 'page' ? pagePath(raw) : raw;
    if (!ACCEPTED[key].test(value) || filterOf(site, key, value).expression.length > MAX_EXPRESSION) return null;
    filters[key] = value;
  }
  return filters;
}

/** alpha-2 codes by the lowercase alpha-3 codes google sends */
export const countryCodes = (): Record<string, string> =>
  Object.fromEntries(Object.entries(countries.getAlpha3Codes()).map(([alpha3, alpha2]) => [alpha3.toLowerCase(), alpha2]));

export interface SearchPoint {
  day: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SearchListRow extends SearchTotals {
  key: string;
  /** null when the row was absent or there is no earlier period */
  previous: SearchTotals | null;
}

export interface SearchCountryRow extends SearchListRow {
  /** alpha-2 code or null for a region google does not name */
  code: string | null;
}

export interface SearchReport {
  range: DayRange;
  coverage: Pick<Coverage, 'first' | 'last' | 'firstIncomplete'>;
  /** previous is null when that period starts before the first day with data */
  summary: { current: SearchTotals; previous: SearchTotals | null };
  /** days google left out are left out here */
  series: { current: SearchPoint[]; previous: SearchPoint[] | null };
  queries: SearchListRow[];
  pages: SearchListRow[];
  countries: SearchCountryRow[];
  devices: SearchListRow[];
  appearance: SearchListRow[];
}

const byClicks = (a: SearchTotals, b: SearchTotals) => b.clicks - a.clicks || b.impressions - a.impressions;
const byImpressions = (a: SearchTotals, b: SearchTotals) => b.impressions - a.impressions;

/** totals per key where rows that share a key are added up */
function totalsByKey(rows: SearchRow[], keyOf: (key: string) => string): Map<string, SearchTotals> {
  const groups = new Map<string, SearchRow[]>();
  for (const row of rows) {
    const key = keyOf(row.keys[0]);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return new Map([...groups].map(([key, group]) => [key, searchTotals(group)]));
}

function ranked(now: Map<string, SearchTotals>, before: Map<string, SearchTotals>): SearchListRow[] {
  const rows = [...now].map(([key, totals]) => ({ key, ...totals, previous: before.get(key) ?? null })).sort(byClicks);
  const seen = rows.slice(MOST_CLICKS).sort(byImpressions).slice(0, MOST_SEEN);
  return [...rows.slice(0, MOST_CLICKS), ...seen.sort(byClicks)];
}

const point = ({ keys, clicks, impressions, ctr, position }: SearchRow): SearchPoint => ({ day: keys[0], clicks, impressions, ctr, position });

export async function searchReport(site: GoogleSite, range: DayRange, filters: SearchFilters, cover: Coverage): Promise<SearchReport> {
  const { first, last, firstIncomplete } = cover;
  const active = KEYS.filter((key) => filters[key] !== undefined);
  const where = active.map((key) => filterOf(site, key, filters[key]!));
  const covered = first !== null && last !== null && range.from <= last && range.to >= first;
  const compared = covered && range.prevFrom >= first;

  const ask = async (dimension: SearchFilter['dimension'] | 'date', startDate: string, endDate: string) =>
    (await searchAnalytics(site, { startDate, endDate, dimensions: [dimension], filters: where, rowLimit: ROW_LIMIT })).rows;

  const daily = !covered ? Promise.resolve([])
    : where.length ? ask('date', compared ? range.prevFrom : range.from, range.to)
    : Promise.resolve(cover.rows);
  const days = (async () => {
    const rows = await daily;
    const between = (from: string, to: string) => rows.filter((r) => r.keys[0] >= from && r.keys[0] <= to);
    const current = between(range.from, range.to);
    const previous = compared ? between(range.prevFrom, range.prevTo) : null;
    return { current, previous, summary: { current: searchTotals(current), previous: previous && searchTotals(previous) } };
  })();

  const list = async (key: SearchFilterKey): Promise<SearchListRow[]> => {
    if (!covered) return [];
    const chosen = filters[key];
    // a filtered dimension has one row and it equals the totals
    if (chosen !== undefined) {
      const { current, previous } = (await days).summary;
      return current.impressions ? [{ key: chosen, ...current, previous: previous?.impressions ? previous : null }] : [];
    }
    const [now, before] = await Promise.all([
      ask(DIMENSIONS[key], range.from, range.to),
      compared ? ask(DIMENSIONS[key], range.prevFrom, range.prevTo) : [],
    ]);
    const keyOf = key === 'page' ? pagePath : (v: string) => v;
    return ranked(totalsByKey(now, keyOf), totalsByKey(before, keyOf));
  };

  const [{ current, previous, summary }, queries, pages, places, devices, appearance] = await Promise.all([
    days, list('query'), list('page'), list('country'), list('device'), list('appearance'),
  ]);
  return {
    range,
    coverage: { first, last, firstIncomplete },
    summary,
    series: { current: current.map(point), previous: previous && previous.map(point) },
    queries,
    pages,
    countries: places.map((row) => ({ ...row, code: countries.alpha3ToAlpha2(row.key.toUpperCase()) ?? null })),
    devices,
    appearance,
  };
}
