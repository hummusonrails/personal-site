// everything the google analytics view shows for one range and the one before it
import { gaDay, runReports, type GaAnswer, type GaFilter } from './analytics-data';
import { addDays, today, type DayRange } from './dates';
import { pagePath, pathVariants } from './paths';
import type { GoogleSite } from './sites';

export interface Totals {
  users: number;
  newUsers: number;
  sessions: number;
  views: number;
  engagedSessions: number;
  /** a fraction or null without sessions */
  engagementRate: number | null;
  /** seconds per session or null without sessions */
  engagementTime: number | null;
  events: number;
  keyEvents: number;
}
export interface DayPoint {
  day: string;
  users: number;
  sessions: number;
  views: number;
  engagementRate: number | null;
}
export interface SessionNumbers {
  sessions: number;
  users: number;
  engagementRate: number | null;
  keyEvents: number;
}
export interface PageNumbers {
  views: number;
  users: number;
  /** seconds per user or null without users */
  engagementTime: number | null;
}
export interface EventNumbers {
  count: number;
  users: number;
  keyEvents: number;
}
export interface Row<T> {
  /** the value as google names it or a page path in one spelling */
  key: string;
  current: T;
  /** null when google counted nothing in the period before */
  previous: T | null;
}
export interface AnalyticsReport {
  range: DayRange;
  timeZone: string;
  /** first day of the range google may still be counting */
  openFrom: string | null;
  /** rare values were folded into one row */
  folded: boolean;
  /** google withheld rows that could identify someone */
  withheld: boolean;
  /** null for a period without any events */
  summary: { current: Totals | null; previous: Totals | null };
  /** days without events are left out */
  series: { current: DayPoint[]; previous: DayPoint[] };
  pages: (Row<PageNumbers> & { title: string })[];
  landings: Row<SessionNumbers>[];
  channels: Row<SessionNumbers>[];
  sources: Row<SessionNumbers>[];
  countries: Row<SessionNumbers>[];
  devices: Row<SessionNumbers>[];
  events: Row<EventNumbers>[];
  hosts: Row<SessionNumbers>[];
}

const NOT_SET = '(not set)';
/** dimensions behind the filters that take google's own value */
const FIELDS = {
  channel: 'sessionDefaultChannelGroup',
  source: 'sessionSourceMedium',
  country: 'countryId',
  device: 'deviceCategory',
  host: 'hostName',
};
const PATH_FIELDS = { page: 'pagePath', landing: 'landingPage' };

function filtersOf(p: URLSearchParams): GaFilter[] {
  const out: GaFilter[] = [];
  for (const [param, field] of Object.entries(PATH_FIELDS)) {
    const path = p.get(param);
    if (path) out.push({ field, values: path === NOT_SET ? [NOT_SET] : pathVariants(path) });
  }
  for (const [param, field] of Object.entries(FIELDS)) {
    const value = p.get(param);
    if (value) out.push({ field, values: [value] });
  }
  return out;
}

const per = (total: number, count: number) => (count ? total / count : null);

// each list is ordered by its first metric
const TOTALS = ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagedSessions', 'userEngagementDuration', 'eventCount', 'keyEvents'];
const totals = ([users, newUsers, sessions, views, engagedSessions, seconds, events, keyEvents]: number[]): Totals => ({
  users, newUsers, sessions, views, engagedSessions,
  engagementRate: per(engagedSessions, sessions), engagementTime: per(seconds, sessions), events, keyEvents,
});
const DAILY = ['activeUsers', 'sessions', 'screenPageViews', 'engagedSessions'];
const SESSIONS = ['sessions', 'activeUsers', 'engagedSessions', 'keyEvents'];
const sessionNumbers = ([sessions, users, engaged, keyEvents]: number[]): SessionNumbers => ({
  sessions, users, engagementRate: per(engaged, sessions), keyEvents,
});
const PAGES = ['screenPageViews', 'activeUsers', 'userEngagementDuration'];
const pageNumbers = ([views, users, seconds]: number[]): PageNumbers => ({ views, users, engagementTime: per(seconds, users) });
const EVENTS = ['eventCount', 'activeUsers', 'keyEvents'];
const eventNumbers = ([count, users, keyEvents]: number[]): EventNumbers => ({ count, users, keyEvents });

/** rows of the current period with rates rebuilt from the sums of merged spellings */
function list<T>(answer: GaAnswer, read: (sums: number[]) => T, nameOf = (key: string) => key): Row<T>[] {
  const sums = new Map<string, { current?: number[]; previous?: number[] }>();
  for (const { period, keys, values } of answer.rows) {
    // google sends zeros for a period in which a value did not appear
    if (!values.some(Boolean)) continue;
    const key = nameOf(keys[0]);
    const both = sums.get(key) ?? {};
    both[period] = both[period]?.map((v, i) => v + values[i]) ?? values;
    sums.set(key, both);
  }
  return [...sums]
    .flatMap(([key, { current, previous }]) => (current ? [{ key, current, previous }] : []))
    .sort((a, b) => b.current[0] - a.current[0])
    .map(({ key, current, previous }) => ({ key, current: read(current), previous: previous ? read(previous) : null }));
}

/** the most viewed title of each path in the current period */
function titles(answer: GaAnswer) {
  const best = new Map<string, { title: string; views: number }>();
  for (const { period, keys: [path, title], values: [views] } of answer.rows) {
    if (period !== 'current' || title === NOT_SET) continue;
    const key = pagePath(path);
    if (views > (best.get(key)?.views ?? 0)) best.set(key, { title, views });
  }
  return best;
}

function points(answer: GaAnswer, period: 'current' | 'previous'): DayPoint[] {
  return answer.rows
    .filter((r) => r.period === period && r.values.some(Boolean))
    .map(({ keys, values: [users, sessions, views, engaged] }) => ({
      day: gaDay(keys[0]), users, sessions, views, engagementRate: per(engaged, sessions),
    }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** builds the report with filters read from the page's parameters */
export async function analyticsReport(site: GoogleSite, range: DayRange, timeZone: string, params: URLSearchParams): Promise<AnalyticsReport> {
  const filters = filtersOf(params);
  const bySessions = (dimension: string, limit: number) => ({ dimensions: [dimension], metrics: SESSIONS, filters, orderBy: 'sessions', limit });
  const answers = await runReports(site, range, [
    { metrics: TOTALS, filters },
    // every day of both periods can come back once per period
    { dimensions: ['date'], metrics: DAILY, filters, limit: range.days * 4 },
    { dimensions: ['pagePath', 'pageTitle'], metrics: PAGES, filters, orderBy: 'screenPageViews', limit: 1000 },
    bySessions('landingPage', 500),
    bySessions(FIELDS.channel, 100),
    bySessions(FIELDS.source, 500),
    bySessions(FIELDS.country, 500),
    bySessions(FIELDS.device, 50),
    { dimensions: ['eventName'], metrics: EVENTS, filters, orderBy: 'eventCount', limit: 500 },
    bySessions(FIELDS.host, 100),
  ]);
  const [total, daily, pages, landings, channels, sources, countries, devices, events, hosts] = answers;
  const totalOf = (period: 'current' | 'previous') => {
    const row = total.rows.find((r) => r.period === period && r.values.some(Boolean));
    return row ? totals(row.values) : null;
  };
  // google may change a day's numbers for 24 to 48 hours
  const open = addDays(today(timeZone), -1);
  const title = titles(pages);
  return {
    range,
    timeZone,
    openFrom: open > range.to ? null : open < range.from ? range.from : open,
    folded: answers.some((a) => a.hasOther),
    withheld: answers.some((a) => a.thresholded),
    summary: { current: totalOf('current'), previous: totalOf('previous') },
    series: { current: points(daily, 'current'), previous: points(daily, 'previous') },
    pages: list(pages, pageNumbers, pagePath).map((r) => ({ ...r, title: title.get(r.key)?.title ?? '' })),
    landings: list(landings, sessionNumbers, pagePath),
    channels: list(channels, sessionNumbers),
    sources: list(sources, sessionNumbers),
    countries: list(countries, sessionNumbers),
    devices: list(devices, sessionNumbers),
    events: list(events, eventNumbers),
    hosts: list(hosts, sessionNumbers),
  };
}
