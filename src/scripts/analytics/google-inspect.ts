// index status of one url as search console reports it
import { el, siteParams } from './desk-kit';
import { webHref } from './desk-links';
import { call, failureMessage, failureOf, messageBox } from './google-view';

interface Inspection {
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

const VERDICT: Record<string, [string, string]> = {
  PASS: ['On Google', 'good'],
  PARTIAL: ['On Google with issues', ''],
  NEUTRAL: ['Not on Google', ''],
  FAIL: ['Not on Google', 'bad'],
};
const STATE: Record<string, string> = {
  ALLOWED: 'Allowed',
  DISALLOWED: 'Blocked',
  INDEXING_ALLOWED: 'Allowed',
  BLOCKED_BY_META_TAG: 'Blocked by a noindex tag',
  BLOCKED_BY_HTTP_HEADER: 'Blocked by a noindex header',
  BLOCKED_BY_ROBOTS_TXT: 'Blocked by robots.txt',
  SUCCESSFUL: 'Successful',
  SOFT_404: 'Soft 404',
  BLOCKED_ROBOTS_TXT: 'Blocked by robots.txt',
  NOT_FOUND: 'Not found (404)',
  ACCESS_DENIED: 'Sign-in required (401)',
  SERVER_ERROR: 'Server error (5xx)',
  REDIRECT_ERROR: 'Redirect error',
  ACCESS_FORBIDDEN: 'Forbidden (403)',
  BLOCKED_4XX: 'Blocked by a 4xx answer',
  INTERNAL_CRAWL_ERROR: 'Crawl error',
  INVALID_URL: 'Invalid URL',
  DESKTOP: 'Googlebot desktop',
  MOBILE: 'Googlebot smartphone',
};
const state = (v: string | null) => (!v || v.endsWith('_UNSPECIFIED') ? null : STATE[v] ?? v);

/** a moment such as Dec 24, 2026, 1:00 PM in the reader's time zone */
export const moment = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** label and value pairs that leave out what google did not report */
export function facts(pairs: [string, string | Node | null | undefined][]) {
  const list = el('dl', 'facts');
  for (const [label, value] of pairs) {
    if (!value) continue;
    const dd = el('dd');
    dd.append(value);
    list.append(el('dt', '', label), dd);
  }
  return list;
}

function draw(host: HTMLElement, r: Inspection) {
  const [title, tone] = VERDICT[r.verdict] ?? ['No verdict from Google', ''];
  const box = el('div', 'message');
  const strong = el('strong', tone, title);
  strong.setAttribute('role', 'status');
  box.append(strong);
  if (r.coverage) box.append(el('span', '', r.coverage));
  host.replaceChildren(box, facts([
    ['URL', r.url],
    ['Last crawl', r.lastCrawl && moment(r.lastCrawl)],
    ['Crawled as', state(r.crawledAs)],
    ['Page fetch', state(r.fetch)],
    ['Crawling', state(r.robots)],
    ['Indexing', state(r.indexing)],
    ['Google canonical', r.googleCanonical],
    ['Page canonical', r.userCanonical],
    ['Sitemap', r.sitemaps.join(', ')],
    ['Linked from', r.referrers.join(', ')],
    ['Rich results', r.richResults && (r.richResults.types.join(', ') || null)],
  ]));
  if (r.link && webHref(r.link)) {
    const more = el('a', 'more', 'Open in Search Console');
    more.href = r.link;
    more.target = '_blank';
    more.rel = 'noopener noreferrer';
    host.append(more);
  }
}

let seq = 0;
/** asks google about one url and draws the answer or the reason there is none */
export async function inspectInto(host: HTMLElement, url: string, ask?: HTMLButtonElement) {
  const mine = ++seq;
  host.replaceChildren(el('p', 'note', 'Asking Google'));
  if (ask) ask.disabled = true;
  try {
    const answer = await call<Inspection>(`/api/admin/search-console/inspect?${siteParams({ url })}`);
    if (mine === seq) draw(host, answer);
  } catch (err) {
    if (mine !== seq) return;
    const f = failureOf(err);
    // a refused address carries no code
    host.replaceChildren(messageBox(f.code ? failureMessage(f, 'Search Console') : { title: 'Could not inspect this address', text: f.error }));
  } finally {
    if (ask) ask.disabled = false;
  }
}
