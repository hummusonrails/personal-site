// search console and google analytics and first-party numbers for every page and for one page
import { analyticsDb, runner } from '../analytics/db';
import type { Row, Runner } from '../analytics/report';
import { VALID_TZ, localSql, offsetMs, offsetSegments, zonedStart } from '../analytics/tz';
import { gaDay, propertyTimeZone, runReports, type GaAnswer, type GaFilter } from './analytics-data';
import { NotConfigured } from './client';
import { addDays, readRange, today, type DayRange } from './dates';
import { pagePath, pageRegex, pathVariants } from './paths';
import { failure, type Failure } from './respond';
import { coverage, searchAnalytics, searchTotals, type Coverage, type SearchRow, type SearchTotals } from './search-console';
// the first-party counts cover this site alone
import { MAIN_SITE as SITE } from './sites';

const PAGE_ROWS = 5000;
const DAY_ROWS = 10_000;
const LIST_ROWS = 200;

export interface Failed { failure: Failure }
export type Settled<T> = T | Failed;

/** days search console has numbers for or nulls while there are none */
export interface SearchDays { first: string | null; last: string | null; firstIncomplete: string | null }
export interface GoogleNotes {
  /** rare values were folded into one row */
  hasOther: boolean;
  /** rows that could identify someone were withheld */
  thresholded: boolean;
}
/** the first day with a recorded visit */
export interface SiteDays { first: string | null }

export interface GoogleTotals {
  views: number;
  users: number;
  /** average seconds per user and null without users */
  engagement: number | null;
}
export interface SiteTotals {
  visitors: number;
  views: number;
  /** average milliseconds on the page and null when none were recorded */
  time: number | null;
}

/** previous is the main number of the period before and null when that period is not fully covered */
type Compared<T> = T & { previous: number | null };
export interface PageRow {
  path: string;
  title: string | null;
  /** compared by clicks */
  search: Compared<SearchTotals> | null;
  /** compared by views */
  google: Compared<GoogleTotals> | null;
  /** compared by views */
  site: Compared<SiteTotals> | null;
}
export interface PageList {
  range: DayRange;
  timeZone: string;
  search: Settled<SearchDays>;
  google: Settled<GoogleNotes>;
  site: Settled<SiteDays>;
  pages: PageRow[];
}

interface Periods<T> { current: T; previous: T | null }
export interface SearchDetail extends SearchDays, Periods<SearchTotals> {
  days: { day: string; clicks: number }[];
  queries: { query: string; clicks: number; impressions: number; ctr: number; position: number }[];
}
export interface GoogleDetail extends GoogleNotes, Periods<GoogleTotals> {
  days: { day: string; views: number }[];
  sources: { channel: string; source: string; views: number; users: number }[];
}
export interface SiteSource { key: string; channel: string; visitors: number; views: number }
export interface SiteDetail extends SiteDays, Periods<SiteTotals> {
  days: { day: string; visitors: number; views: number }[];
  channels: SiteSource[];
  referrers: SiteSource[];
}
export interface PageDetail {
  range: DayRange;
  timeZone: string;
  path: string;
  title: string | null;
  search: Settled<SearchDetail>;
  google: Settled<GoogleDetail>;
  site: Settled<SiteDetail>;
}

const failed = (v: unknown): v is Failed => typeof v === 'object' && v !== null && 'failure' in v;

async function settle<T>(load: () => Promise<T>): Promise<Settled<T>> {
  try {
    return await load();
  } catch (err) {
    return { failure: failure(err) };
  }
}

const num = (v: unknown) => Number(v ?? 0);

function groupBy<T>(rows: T[], keyOf: (row: T) => string) {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = out.get(key);
    if (group) group.push(row);
    else out.set(key, [row]);
  }
  return out;
}

/** the browser's zone when the runtime knows it */
function browserZone(tz: string | null): string {
  if (!tz || !VALID_TZ.test(tz)) return 'UTC';
  try {
    today(tz);
    return tz;
  } catch {
    return 'UTC';
  }
}

interface Dates { range: DayRange; zone: string; cover: Settled<Coverage>; gaZone: Settled<string> }

/** one range for every source or null when the range is bad */
async function readDates(p: URLSearchParams): Promise<Dates | null> {
  const [cover, gaZone] = await Promise.all([settle(() => coverage(SITE)), settle(() => propertyTimeZone(SITE))]);
  const zone = failed(gaZone) ? browserZone(p.get('tz')) : gaZone;
  const now = today(zone);
  const yesterday = addDays(now, -1);
  const end = !failed(cover) && cover.rows.length && cover.end < yesterday ? cover.end : yesterday;
  const range = readRange(p, end, now);
  return range && { range, zone, cover, gaZone };
}

// ---- search console

const searchDays = ({ first, last, firstIncomplete }: Coverage): SearchDays => ({ first, last, firstIncomplete });

/** the part of the range with data and whether the period before is covered */
function searchSpan(cover: Coverage, range: DayRange) {
  if (!cover.first || !cover.last || cover.first > range.to || cover.last < range.from) return null;
  return { from: cover.first > range.from ? cover.first : range.from, to: range.to, compared: cover.first <= range.prevFrom };
}

async function searchPages(range: DayRange, cover: Coverage) {
  const span = searchSpan(cover, range);
  const load = async (from: string, to: string) => {
    const { rows } = await searchAnalytics(SITE, { startDate: from, endDate: to, dimensions: ['page'], rowLimit: PAGE_ROWS });
    return groupBy(rows, (r) => pagePath(r.keys[0]));
  };
  const none = new Map<string, SearchRow[]>();
  const [current, previous] = span
    ? await Promise.all([load(span.from, span.to), span.compared ? load(range.prevFrom, range.prevTo) : null])
    : [none, null];
  return { about: searchDays(cover), current, previous };
}

async function searchPage(range: DayRange, cover: Coverage, path: string): Promise<SearchDetail> {
  const span = searchSpan(cover, range);
  if (!span) return { ...searchDays(cover), current: searchTotals([]), previous: null, days: [], queries: [] };
  const filters = [{ dimension: 'page' as const, operator: 'includingRegex' as const, expression: pageRegex(SITE, path) }];
  const [days, queries] = await Promise.all([
    searchAnalytics(SITE, {
      startDate: span.compared ? range.prevFrom : span.from, endDate: span.to, dimensions: ['date'], filters, rowLimit: DAY_ROWS,
    }),
    searchAnalytics(SITE, { startDate: span.from, endDate: span.to, dimensions: ['query'], filters, rowLimit: LIST_ROWS }),
  ]);
  return {
    ...searchDays(cover),
    current: searchTotals(days.rows.filter((r) => r.keys[0] >= range.from)),
    previous: span.compared ? searchTotals(days.rows.filter((r) => r.keys[0] < range.from)) : null,
    days: days.rows.map((r) => ({ day: r.keys[0], clicks: r.clicks })),
    queries: queries.rows.map(({ keys, clicks, impressions, ctr, position }) => ({ query: keys[0], clicks, impressions, ctr, position })),
  };
}

// ---- google analytics

const ON_SITE: GaFilter = { field: 'hostName', values: SITE.hosts };
const GA_TOTALS = ['screenPageViews', 'activeUsers', 'userEngagementDuration'];

/** rebuilds the average from the sums of views and users and seconds */
function gaTotals(rows: { values: number[] }[]): GoogleTotals {
  let views = 0, users = 0, seconds = 0;
  for (const { values } of rows) {
    views += values[0];
    users += values[1];
    seconds += values[2];
  }
  return { views, users, engagement: users ? seconds / users : null };
}

const gaNotes = (reports: GaAnswer[]): GoogleNotes => ({
  hasOther: reports.some((r) => r.hasOther),
  thresholded: reports.some((r) => r.thresholded),
});

/** the title with the most views where the current period goes first */
function topTitle(rows: { period: string; title: string; views: number }[]): string | null {
  for (const period of ['current', 'previous']) {
    const views = new Map<string, number>();
    for (const r of rows) {
      if (r.period === period && r.title && r.title !== '(not set)' && r.title !== '(other)') views.set(r.title, (views.get(r.title) ?? 0) + r.views);
    }
    const [best] = [...views].sort((a, b) => b[1] - a[1]);
    if (best) return best[0];
  }
  return null;
}

async function googlePages(range: DayRange) {
  const [totals, titles] = await runReports(SITE, range, [
    { dimensions: ['pagePath'], metrics: GA_TOTALS, filters: [ON_SITE], orderBy: 'screenPageViews', limit: PAGE_ROWS },
    { dimensions: ['pagePath', 'pageTitle'], metrics: ['screenPageViews'], filters: [ON_SITE], orderBy: 'screenPageViews', limit: PAGE_ROWS },
  ]);
  // a page seen in one period can come back with a row of zeros for the other
  const of = (period: string) =>
    groupBy(totals.rows.filter((r) => r.period === period && r.values.some(Boolean)), (r) => pagePath(r.keys[0]));
  const named = groupBy(titles.rows, (r) => pagePath(r.keys[0]));
  return {
    about: gaNotes([totals]),
    current: of('current'),
    previous: of('previous'),
    title: (path: string) => topTitle((named.get(path) ?? []).map((r) => ({ period: r.period, title: r.keys[1], views: r.values[0] }))),
  };
}

async function googlePage(range: DayRange, path: string) {
  const filters = [ON_SITE, { field: 'pagePath', values: pathVariants(path) }];
  const [totals, days, sources] = await runReports(SITE, range, [
    { metrics: GA_TOTALS, filters },
    { dimensions: ['date', 'pageTitle'], metrics: ['screenPageViews'], filters, limit: DAY_ROWS },
    {
      dimensions: ['sessionDefaultChannelGroup', 'sessionSourceMedium'], metrics: ['screenPageViews', 'activeUsers'],
      filters, orderBy: 'screenPageViews', limit: LIST_ROWS,
    },
  ]);
  const detail: GoogleDetail = {
    ...gaNotes([totals, days, sources]),
    current: gaTotals(totals.rows.filter((r) => r.period === 'current')),
    previous: gaTotals(totals.rows.filter((r) => r.period === 'previous')),
    days: [...groupBy(days.rows, (r) => gaDay(r.keys[0]))]
      .map(([day, rows]) => ({ day, views: rows.reduce((sum, r) => sum + r.values[0], 0) }))
      .sort((a, b) => a.day.localeCompare(b.day)),
    sources: sources.rows.filter((r) => r.period === 'current')
      .map(({ keys, values }) => ({ channel: keys[0], source: keys[1], views: values[0], users: values[1] })),
  };
  return { detail, title: topTitle(days.rows.map((r) => ({ period: r.period, title: r.keys[1], views: r.values[0] }))) };
}

// ---- first-party

// stored paths have no host or query so only the slash at the end differs
const PAGE = `CASE WHEN rtrim(path, '/') = '' THEN '/' ELSE rtrim(path, '/') END`;
const VIEWS = `kind = 'pv' AND ts >= ? AND ts < ?`;
const COUNTS = `count(DISTINCT visitor) AS visitors, count(*) AS views`;
const TIMES = `COALESCE(sum(engaged_ms), 0) AS engaged, count(engaged_ms) AS timed`;

function siteDb(): Runner {
  const db = analyticsDb();
  if (!db) throw new NotConfigured(['ANALYTICS_DATABASE_URL']);
  return runner(db);
}

/** the instant a calendar day starts in a zone */
function dayStart(tz: string, day: string): number {
  const noon = Date.parse(`${day}T12:00:00Z`);
  return zonedStart(tz, 'day', new Date(noon - offsetMs(tz, new Date(noon)))).getTime();
}

const siteTotals = (rows: Row[]): SiteTotals => {
  const sum = (key: string) => rows.reduce((total, r) => total + num(r[key]), 0);
  const timed = sum('timed');
  return { visitors: sum('visitors'), views: sum('views'), time: timed ? sum('engaged') / timed : null };
};

async function siteSpan(run: Runner, range: DayRange, tz: string) {
  const [bounds] = await run(`SELECT min(ts) AS first FROM analytics_hits WHERE kind = 'pv'`, []);
  const first = bounds?.first == null ? null : today(tz, new Date(num(bounds.first)));
  const from = dayStart(tz, range.from);
  return {
    first,
    compared: !!first && first <= range.prevFrom,
    current: [from, dayStart(tz, addDays(range.to, 1))],
    previous: [dayStart(tz, range.prevFrom), from],
  };
}

async function sitePages(range: DayRange, tz: string) {
  const run = siteDb();
  const span = await siteSpan(run, range, tz);
  const load = async (period: number[]) => {
    const rows = await run(
      `SELECT ${PAGE} AS page, max(title) AS title, ${COUNTS}, ${TIMES}
         FROM analytics_hits WHERE ${VIEWS} GROUP BY 1 ORDER BY views DESC LIMIT ${PAGE_ROWS}`,
      period,
    );
    return groupBy(rows, (r) => pagePath(String(r.page)));
  };
  const [current, previous] = await Promise.all([load(span.current), span.compared ? load(span.previous) : null]);
  return { about: { first: span.first }, current, previous };
}

async function sitePage(range: DayRange, tz: string, path: string) {
  const run = siteDb();
  const span = await siteSpan(run, range, tz);
  const names = [path, encodeURI(path)];
  const where = `${VIEWS} AND ${PAGE} IN (?, ?)`;
  const totals = (period: number[]) =>
    run(`SELECT max(title) AS title, ${COUNTS}, ${TIMES} FROM analytics_hits WHERE ${where}`, [...period, ...names]);
  const top = async (key: string, extra = ''): Promise<SiteSource[]> =>
    (await run(
      `SELECT ${key} AS key, max(channel) AS channel, ${COUNTS}
         FROM analytics_hits WHERE ${where}${extra} GROUP BY 1 ORDER BY 3 DESC, 4 DESC LIMIT ${LIST_ROWS}`,
      [...span.current, ...names],
    )).map((r) => ({ key: String(r.key), channel: String(r.channel), visitors: num(r.visitors), views: num(r.views) }));
  const [start] = span.compared ? span.previous : span.current;
  const [, end] = span.current;
  const local = localSql('ts', offsetSegments(tz, start, end));
  const [current, previous, days, channels, referrers] = await Promise.all([
    totals(span.current),
    span.compared ? totals(span.previous) : null,
    run(
      `SELECT strftime('%Y-%m-%d', ${local.sql} / 1000, 'unixepoch') AS day, ${COUNTS}
         FROM analytics_hits WHERE ${where} GROUP BY 1 ORDER BY 1`,
      [...local.args, start, end, ...names],
    ),
    top('channel'),
    top('ref_host', ' AND ref_host IS NOT NULL'),
  ]);
  const detail: SiteDetail = {
    first: span.first,
    current: siteTotals(current),
    previous: previous && siteTotals(previous),
    days: days.map((r) => ({ day: String(r.day), visitors: num(r.visitors), views: num(r.views) })),
    channels,
    referrers,
  };
  const title = current[0]?.title ?? previous?.[0]?.title;
  return { detail, title: title ? String(title) : null };
}

// ---- reports

/** numbers of the page in both periods or null when neither has a row for it */
function compared<R, T>(
  source: { current: Map<string, R[]>; previous: Map<string, R[]> | null }, path: string, totals: (rows: R[]) => T, main: (t: T) => number,
): Compared<T> | null {
  const now = source.current.get(path);
  const before = source.previous?.get(path);
  if (!now && !before) return null;
  return { ...totals(now ?? []), previous: source.previous && main(totals(before ?? [])) };
}

async function listReport({ range, zone, cover, gaZone }: Dates): Promise<PageList> {
  const [search, google, site] = await Promise.all([
    failed(cover) ? cover : settle(() => searchPages(range, cover)),
    failed(gaZone) ? gaZone : settle(() => googlePages(range)),
    settle(() => sitePages(range, zone)),
  ]);
  const paths = new Set<string>();
  for (const source of [search, google, site]) {
    if (failed(source)) continue;
    // google names rows that are no page in parentheses
    for (const path of source.current.keys()) if (path.startsWith('/')) paths.add(path);
  }
  const pages = [...paths].map((path): PageRow => {
    const seen = failed(site) ? null : site.current.get(path)?.find((r) => r.title)?.title;
    return {
      path,
      title: (failed(google) ? null : google.title(path)) ?? (seen ? String(seen) : null),
      search: failed(search) ? null : compared(search, path, searchTotals, (t) => t.clicks),
      google: failed(google) ? null : compared(google, path, gaTotals, (t) => t.views),
      site: failed(site) ? null : compared(site, path, siteTotals, (t) => t.views),
    };
  });
  pages.sort((a, b) =>
    (b.site?.views ?? 0) - (a.site?.views ?? 0) || (b.google?.views ?? 0) - (a.google?.views ?? 0)
    || (b.search?.clicks ?? 0) - (a.search?.clicks ?? 0) || (b.search?.impressions ?? 0) - (a.search?.impressions ?? 0)
    || a.path.localeCompare(b.path));
  return {
    range,
    timeZone: zone,
    search: failed(search) ? search : search.about,
    google: failed(google) ? google : google.about,
    site: failed(site) ? site : site.about,
    pages,
  };
}

async function detailReport({ range, zone, cover, gaZone }: Dates, path: string): Promise<PageDetail> {
  const [search, google, site] = await Promise.all([
    failed(cover) ? cover : settle(() => searchPage(range, cover, path)),
    failed(gaZone) ? gaZone : settle(() => googlePage(range, path)),
    settle(() => sitePage(range, zone, path)),
  ]);
  return {
    range,
    timeZone: zone,
    path,
    title: (failed(google) ? null : google.title) ?? (failed(site) ? null : site.title),
    search,
    google: failed(google) ? google : google.detail,
    site: failed(site) ? site : site.detail,
  };
}

/** every page or the one in path and null when the range is bad */
export async function pagesReport(p: URLSearchParams, path: string | null): Promise<PageList | PageDetail | null> {
  const dates = await readDates(p);
  if (!dates) return null;
  return path === null ? listReport(dates) : detailReport(dates, path);
}
