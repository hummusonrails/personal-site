// search console api for the property of a site with days in pacific time
import { SITEMAP_SCOPE, cached, forget, google, required } from './client';
import { addDays, today } from './dates';
import type { GoogleSite } from './sites';

const API = 'https://www.googleapis.com/webmasters/v3/sites';
const HOUR = 3600_000;
export const SEARCH_TZ = 'America/Los_Angeles';

const property = (site: GoogleSite) => required(site.searchEnv);
const base = (site: GoogleSite) => `${API}/${encodeURIComponent(property(site))}`;

export type SearchDimension = 'date' | 'query' | 'page' | 'country' | 'device' | 'searchAppearance';

export interface SearchFilter {
  dimension: Exclude<SearchDimension, 'date'>;
  operator?: 'equals' | 'includingRegex';
  expression: string;
}

export interface SearchQuery {
  startDate: string;
  endDate: string;
  /** searchAppearance only works as the single dimension */
  dimensions?: SearchDimension[];
  filters?: SearchFilter[];
  /** 1 to 25000 */
  rowLimit?: number;
}

export interface SearchRow {
  keys: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SearchAnswer {
  rows: SearchRow[];
  /** first day google is still counting when the rows are by date */
  firstIncomplete: string | null;
}

/** one query with preliminary days included and kept for an hour */
export function searchAnalytics(site: GoogleSite, q: SearchQuery): Promise<SearchAnswer> {
  const body = {
    startDate: q.startDate,
    endDate: q.endDate,
    dimensions: q.dimensions ?? [],
    dataState: 'all',
    rowLimit: q.rowLimit ?? 1000,
    ...(q.filters?.length ? { dimensionFilterGroups: [{ filters: q.filters }] } : {}),
  };
  const url = `${base(site)}/searchAnalytics/query`;
  return cached(`gsc:${site.key}:${JSON.stringify(body)}`, HOUR, async () => {
    const res = await google<{
      rows?: SearchRow[];
      metadata?: { first_incomplete_date?: string; firstIncompleteDate?: string };
    }>('POST', url, body);
    return {
      rows: res.rows ?? [],
      firstIncomplete: res.metadata?.first_incomplete_date ?? res.metadata?.firstIncompleteDate ?? null,
    };
  });
}

export interface Coverage {
  /** one row per day with data for the whole site and oldest first */
  rows: SearchRow[];
  /** first and last day with data or null while there is none */
  first: string | null;
  last: string | null;
  firstIncomplete: string | null;
  /** the last day google has finished counting where preset ranges end */
  end: string;
}

/** the 16 months search console keeps by day so one call answers every range */
export async function coverage(site: GoogleSite): Promise<Coverage> {
  const now = today(SEARCH_TZ);
  const start = new Date(`${now}T00:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() - 16);
  const { rows, firstIncomplete } = await searchAnalytics(site, {
    startDate: start.toISOString().slice(0, 10), endDate: now, dimensions: ['date'],
  });
  const first = rows[0]?.keys[0] ?? null;
  const last = rows.at(-1)?.keys[0] ?? null;
  const settled = firstIncomplete && first && first < firstIncomplete ? addDays(firstIncomplete, -1) : null;
  return { rows, first, last, firstIncomplete, end: settled ?? last ?? addDays(now, -1) };
}

export interface SearchTotals {
  clicks: number;
  impressions: number;
  ctr: number;
  /** weighted by impressions and null without any */
  position: number | null;
}

export function searchTotals(rows: Pick<SearchRow, 'clicks' | 'impressions' | 'position'>[]): SearchTotals {
  let clicks = 0, impressions = 0, weighted = 0;
  for (const r of rows) {
    clicks += r.clicks;
    impressions += r.impressions;
    weighted += r.position * r.impressions;
  }
  return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? weighted / impressions : null };
}

export interface Sitemap {
  path: string;
  /** the index that lists this sitemap */
  parent: string | null;
  lastSubmitted: string | null;
  lastDownloaded: string | null;
  isPending: boolean;
  isIndex: boolean;
  warnings: number;
  errors: number;
  /** urls listed by content type */
  contents: { type: string; submitted: number }[];
}

interface RawSitemap {
  path: string;
  lastSubmitted?: string;
  lastDownloaded?: string;
  isPending?: boolean;
  isSitemapsIndex?: boolean;
  warnings?: string;
  errors?: string;
  contents?: { type: string; submitted?: string }[];
}

const listSitemaps = async (site: GoogleSite, parent: string | null = null): Promise<Sitemap[]> => {
  const query = parent ? `?sitemapIndex=${encodeURIComponent(parent)}` : '';
  const answer = await google<{ sitemap?: RawSitemap[] }>('GET', `${base(site)}/sitemaps${query}`);
  return (answer?.sitemap ?? []).map((s) => ({
    path: s.path,
    parent,
    lastSubmitted: s.lastSubmitted ?? null,
    lastDownloaded: s.lastDownloaded ?? null,
    isPending: !!s.isPending,
    isIndex: !!s.isSitemapsIndex,
    warnings: Number(s.warnings ?? 0),
    errors: Number(s.errors ?? 0),
    contents: (s.contents ?? []).map((c) => ({ type: c.type, submitted: Number(c.submitted ?? 0) })),
  }));
};

/** submitted sitemaps with each index followed by the sitemaps inside it */
export const sitemaps = (site: GoogleSite): Promise<Sitemap[]> =>
  cached(`sitemaps:${site.key}`, 5 * 60_000, async () => {
    const all = await listSitemaps(site);
    const inside = await Promise.all(all.map((s) => (s.isIndex ? listSitemaps(site, s.path) : [])));
    return all.flatMap((s, i) => [s, ...inside[i]]);
  });

/** submits a sitemap of the site with the write scope that only this call uses */
export async function submitSitemap(site: GoogleSite, sitemap: string): Promise<void> {
  await google('PUT', `${base(site)}/sitemaps/${encodeURIComponent(sitemap)}`, undefined, SITEMAP_SCOPE);
  forget(`sitemaps:${site.key}`);
}

export interface Inspection {
  url: string;
  link: string | null;
  verdict: string;
  coverage: string | null;
  robots: string | null;
  indexing: string | null;
  fetch: string | null;
  lastCrawl: string | null;
  crawledAs: string | null;
  googleCanonical: string | null;
  userCanonical: string | null;
  sitemaps: string[];
  referrers: string[];
  richResults: { verdict: string; types: string[] } | null;
}

interface RawInspection {
  inspectionResult?: {
    inspectionResultLink?: string;
    indexStatusResult?: {
      verdict?: string; coverageState?: string; robotsTxtState?: string; indexingState?: string; pageFetchState?: string;
      lastCrawlTime?: string; crawledAs?: string; googleCanonical?: string; userCanonical?: string; sitemap?: string[]; referringUrls?: string[];
    };
    richResultsResult?: { verdict?: string; detectedItems?: { richResultType?: string }[] };
  };
}

/** what google's index holds for one url and kept for an hour */
export function inspect(site: GoogleSite, url: string): Promise<Inspection> {
  const siteUrl = property(site);
  return cached(`inspect:${url}`, HOUR, async () => {
    const { inspectionResult: r } = await google<RawInspection>(
      'POST', 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { inspectionUrl: url, siteUrl },
    );
    const s = r?.indexStatusResult ?? {};
    const rich = r?.richResultsResult;
    return {
      url,
      link: r?.inspectionResultLink ?? null,
      verdict: s.verdict ?? 'VERDICT_UNSPECIFIED',
      coverage: s.coverageState ?? null,
      robots: s.robotsTxtState ?? null,
      indexing: s.indexingState ?? null,
      fetch: s.pageFetchState ?? null,
      lastCrawl: s.lastCrawlTime ?? null,
      crawledAs: s.crawledAs ?? null,
      googleCanonical: s.googleCanonical ?? null,
      userCanonical: s.userCanonical ?? null,
      sitemaps: s.sitemap ?? [],
      referrers: s.referringUrls ?? [],
      richResults: rich ? { verdict: rich.verdict ?? 'VERDICT_UNSPECIFIED', types: (rich.detectedItems ?? []).map((i) => i.richResultType ?? '').filter(Boolean) } : null,
    };
  });
}
