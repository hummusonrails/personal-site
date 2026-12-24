// google analytics data api for the property of a site
import { cached, google, required } from './client';
import type { DayRange } from './dates';
import type { GoogleSite } from './sites';

const API = 'https://analyticsdata.googleapis.com/v1beta';
const BATCH = 5;
const HALF_HOUR = 30 * 60_000;
const DAY = 86400_000;

export interface GaFilter {
  field: string;
  /** exact values of which any may match */
  values: string[];
}

export interface GaReport {
  /** up to 8 because the comparison takes the ninth */
  dimensions?: string[];
  /** up to 10 */
  metrics: string[];
  filters?: GaFilter[];
  /** metric to order by with the highest first */
  orderBy?: string;
  /** rows across both periods together so allow twice what is shown */
  limit?: number;
}

export interface GaRow {
  period: 'current' | 'previous';
  keys: string[];
  /** in the order of the report's metrics */
  values: number[];
}

export interface GaAnswer {
  /** google leaves out rows without events so a key can miss a period */
  rows: GaRow[];
  timeZone: string;
  /** rare values were folded into one (other) row */
  hasOther: boolean;
  /** google withheld rows that could identify someone */
  thresholded: boolean;
}

interface RawReport {
  rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[];
  metadata?: { timeZone?: string; dataLossFromOtherRow?: boolean; subjectToThresholding?: boolean };
}

const property = (site: GoogleSite) => `${API}/properties/${encodeURIComponent(required(site.analyticsEnv).replace(/^properties\//, ''))}`;

const filterOf = (filters: GaFilter[] = []) => {
  const expressions = filters.map((f) => ({ filter: { fieldName: f.field, inListFilter: { values: f.values, caseSensitive: true } } }));
  return expressions.length ? { dimensionFilter: { andGroup: { expressions } } } : {};
};

// one batch at a time keeps within the ten concurrent reports a property allows
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

/** runs the reports for the range and the one before it and keeps them for 30 minutes */
export function runReports(site: GoogleSite, range: DayRange, reports: GaReport[]): Promise<GaAnswer[]> {
  const requests = reports.map((r) => ({
    dateRanges: [
      { startDate: range.from, endDate: range.to, name: 'current' },
      { startDate: range.prevFrom, endDate: range.prevTo, name: 'previous' },
    ],
    dimensions: (r.dimensions ?? []).map((name) => ({ name })),
    metrics: r.metrics.map((name) => ({ name })),
    ...filterOf(r.filters),
    ...(r.orderBy ? { orderBys: [{ metric: { metricName: r.orderBy }, desc: true }] } : {}),
    limit: String(r.limit ?? 1000),
  }));
  const url = `${property(site)}:batchRunReports`;
  return cached(`ga:${site.key}:${JSON.stringify(requests)}`, HALF_HOUR, async () => {
    const out: GaAnswer[] = [];
    for (let i = 0; i < requests.length; i += BATCH) {
      const chunk = requests.slice(i, i + BATCH);
      const res = await inTurn(() => google<{ reports?: RawReport[] }>('POST', url, { requests: chunk }));
      for (let k = 0; k < chunk.length; k++) out.push(answer(res.reports?.[k] ?? {}));
    }
    return out;
  });
}

function answer(r: RawReport): GaAnswer {
  return {
    rows: (r.rows ?? []).map((row) => {
      // the period is the last dimension of every row
      const keys = (row.dimensionValues ?? []).map((d) => d.value ?? '');
      const period = keys.pop() === 'previous' ? 'previous' : 'current';
      return { period, keys, values: (row.metricValues ?? []).map((m) => Number(m.value ?? 0)) };
    }),
    timeZone: r.metadata?.timeZone ?? 'UTC',
    hasOther: !!r.metadata?.dataLossFromOtherRow,
    thresholded: !!r.metadata?.subjectToThresholding,
  };
}

/** the time zone that decides where the property's days start */
export function propertyTimeZone(site: GoogleSite): Promise<string> {
  const url = `${property(site)}:runReport`;
  return cached(`ga-tz:${url}`, DAY, async () => {
    const res = await google<RawReport>('POST', url, {
      dateRanges: [{ startDate: 'yesterday', endDate: 'yesterday' }], metrics: [{ name: 'sessions' }],
    });
    return res.metadata?.timeZone ?? 'UTC';
  });
}

/** the date dimension comes back as YYYYMMDD */
export const gaDay = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
