// search console view with the report and the sitemaps and the url inspection
import type { SearchTotals, Sitemap } from '../../lib/google/search-console';
import type { SearchFilterKey, SearchListRow, SearchPoint, SearchReport } from '../../lib/google/search-report';
import { toast } from '../admin/cms';
import {
  addDays, compact, compactOr, country, el, flag, fmtDay, lineChart, nf, pageSite, parseYmd, pct, rangeHash, rankList, share, signed, siteParams, tile,
  ymd, type Col,
} from './desk-kit';
import { facts, inspectInto, moment } from './google-inspect';
import {
  call, failureMessage, failureOf, fill, googleView, messageBox, rangeText, tabs, type Message, type View,
} from './google-view';

const SOURCE = 'Search Console';
const sitemapsUrl = () => `/api/admin/search-console/sitemaps?${siteParams()}`;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

interface Metric {
  label: string;
  value: (t: SearchTotals) => string;
  delta: (now: SearchTotals, before: SearchTotals) => number | null;
  unit?: (abs: number) => string;
  good: boolean;
  /** one day on the chart and null for a gap */
  day: (p: SearchPoint) => number | null;
  /** a day without impressions */
  none: number | null;
  /** unit after a value in the tooltip */
  name: string;
  format?: (v: number) => string;
  axis?: (v: number) => string;
  invert?: boolean;
}
const round = (v: number, digits: number) => Number(v.toFixed(digits));
const METRICS: Record<string, Metric> = {
  clicks: {
    label: 'Clicks', name: 'clicks', good: true, none: 0,
    value: (t) => compactOr(t.clicks), delta: (now, before) => pct(now.clicks, before.clicks), day: (p) => p.clicks,
  },
  impressions: {
    label: 'Impressions', name: 'impressions', good: true, none: 0,
    value: (t) => compactOr(t.impressions), delta: (now, before) => pct(now.impressions, before.impressions), day: (p) => p.impressions,
  },
  ctr: {
    label: 'CTR', name: 'CTR', good: true, none: null,
    value: (t) => share(t.ctr),
    delta: (now, before) => (now.impressions && before.impressions ? round((now.ctr - before.ctr) * 100, 1) : null),
    unit: (abs) => `${abs.toFixed(1)} pts`,
    day: (p) => (p.impressions ? p.ctr * 100 : null),
    format: (v) => `${v.toFixed(1)}%`,
    axis: (v) => `${compact.format(v)}%`,
  },
  position: {
    label: 'Average position', name: 'average position', good: false, none: null, invert: true,
    value: (t) => (t.position === null ? 'No data' : t.position.toFixed(1)),
    delta: (now, before) => (now.position === null || before.position === null ? null : round(now.position - before.position, 1)),
    unit: (abs) => abs.toFixed(1),
    day: (p) => (p.impressions ? p.position : null),
    format: (v) => v.toFixed(1),
  },
};

function tiles(r: SearchReport, view: View, chosen: string) {
  const { current, previous } = r.summary;
  const host = $('tiles');
  const focused = [...host.children].findIndex((e) => e === document.activeElement);
  host.replaceChildren(...Object.entries(METRICS).map(([key, m]) => tile({
    label: m.label, value: m.value(current), delta: previous && m.delta(current, previous), good: m.good, unit: m.unit,
    pressed: key === chosen, onPick: () => view.setOption('metric', key),
  }, view.prevLabel)));
  if (focused >= 0) (host.children[focused] as HTMLElement).focus({ preventScroll: true });
}

function trend(r: SearchReport, view: View, m: Metric) {
  const { first, last, firstIncomplete } = r.coverage;
  // days google has no data for at all are gaps and not zeros
  const line = (from: string, to: string, points: SearchPoint[]) => {
    const { days, values } = fill(from, to, points, m.day, m.none);
    return { days, values: values.map((v, i) => (ymd(days[i]) < first! || ymd(days[i]) > last! ? null : v)) };
  };
  const now = line(r.range.from, r.range.to, r.series.current);
  const before = r.series.previous && line(r.range.prevFrom, r.range.prevTo, r.series.previous);
  $('trend-title').textContent = m.label;
  lineChart($('trend'), $('trend-legend'), view.tip, {
    title: m.label, name: m.name, format: m.format, axis: m.axis, invert: m.invert,
    label: rangeText(r.range.from, r.range.to),
    days: now.days, current: now.values,
    prevDays: before?.days ?? [], previous: before?.values ?? null,
    openFrom: firstIncomplete ? now.days.findIndex((d) => ymd(d) >= firstIncomplete) : undefined,
    empty: 'No clicks in these dates.',
  });
}

function columns(rows: SearchListRow[], compared: boolean): Col<SearchListRow>[] {
  const rise = (r: SearchListRow) => pct(r.clicks, r.previous?.clicks ?? 0);
  const steepest = Math.max(0, ...rows.map((r) => rise(r) ?? 0));
  const change: Col<SearchListRow> = {
    label: 'Change', wide: true,
    value: (r) => { const c = rise(r); return c === null ? (r.clicks ? 'new' : '') : signed(c); },
    num: (r) => rise(r) ?? (r.clicks ? steepest + 1 : 0),
    tone: (r) => { const c = rise(r); return !c ? '' : c > 0 ? 'up' : 'down'; },
  };
  return [
    { label: 'Clicks', value: (r) => nf.format(r.clicks), num: (r) => r.clicks },
    ...(compared ? [change] : []),
    { label: 'Impressions', value: (r) => compactOr(r.impressions), num: (r) => r.impressions },
    { label: 'CTR', value: (r) => share(r.ctr), num: (r) => r.ctr },
    { label: 'Position', value: (r) => (r.position ?? 0).toFixed(1), num: (r) => r.position ?? 0, low: true },
  ];
}

/** TRANSLATED_RESULT as Translated result */
const words = (v: string) =>
  v.toLowerCase().replace(/_/g, ' ').replace(/\bamp\b/g, 'AMP').replace(/^[a-z]/, (c) => c.toUpperCase());
const place = (alpha3: string, alpha2?: string | null) =>
  (alpha2 ? country(alpha2) : alpha3 === 'zzz' ? 'Unknown' : alpha3.toUpperCase());

const chosenTabs = new Map<string, string>();

function draw(r: SearchReport, view: View) {
  const chosen = Object.hasOwn(METRICS, view.option('metric')) ? view.option('metric') : 'clicks';
  const { first, last, firstIncomplete } = r.coverage;
  const settled = firstIncomplete && firstIncomplete > first! ? addDays(parseYmd(firstIncomplete), -1) : parseYmd(last!);
  $('through').textContent = `Complete through ${fmtDay(settled, true)}`;
  tiles(r, view, chosen);
  trend(r, view, METRICS[chosen]);

  const list = <T extends SearchListRow>(
    body: HTMLElement, key: SearchFilterKey, head: string, rows: T[], label: (row: T) => string, empty = 'Nothing here for these dates.',
  ) => rankList<T>(body, view.lists, {
    name: `search-${key}`, head, rows, label, empty,
    cols: columns(rows, !!r.summary.previous),
    bar: (row) => row.clicks,
    pick: view.filters[key] ? undefined : (row) => view.filter({ [key]: row.key }),
  });
  list($('queries'), 'query', 'Query', r.queries, (x) => x.key, 'Google lists no queries here. It leaves out rare ones.');
  list($('pages'), 'page', 'Page', r.pages, (x) => x.key);
  list($('countries'), 'country', 'Country', r.countries, (x) => (x.code ? `${flag(x.code)}  ${place(x.key, x.code)}` : place(x.key)));
  tabs(document.querySelector<HTMLElement>('[data-panel="kinds"]')!, chosenTabs, (tab, body) => (tab === 'device'
    ? list(body, 'device', 'Device', r.devices, (x) => words(x.key))
    : list(body, 'appearance', 'Appearance', r.appearance, (x) => words(x.key), 'No special search appearances in these dates.')));
}

function empty(r: SearchReport, view: View): Message | null {
  const { first, last } = r.coverage;
  if (!first || !last) return { title: 'No search data yet', text: 'Google has not reported any searches for this site.' };
  if (r.summary.current.impressions) return null;
  if (Object.keys(view.filters).length) {
    return { title: 'Nothing matches these filters', text: `Google has no impressions to show for ${rangeText(r.range.from, r.range.to)}.` };
  }
  return { title: 'No search data in these dates', text: `Google has data for ${rangeText(first, last)}.` };
}

// ---- sitemaps
interface SitemapAnswer { url: string; sitemaps: Sitemap[] }

const counted = (n: number, one: string) => `${nf.format(n)} ${one}${n === 1 ? '' : 's'}`;

function sitemapStatus(s: Sitemap) {
  const box = el('span', '', s.isPending ? 'Waiting for Google' : s.lastDownloaded ? 'Read' : 'Not read');
  if (s.errors) box.append(', ', el('span', 'bad', counted(s.errors, 'error')));
  if (s.warnings) box.append(', ', counted(s.warnings, 'warning'));
  return box;
}
/** a plain number for web pages alone and one number per type otherwise */
const listed = ({ contents }: Sitemap) => (contents.every((c) => c.type.toLowerCase() === 'web')
  ? contents.map((c) => nf.format(c.submitted)).join(', ')
  : contents.map((c) => `${nf.format(c.submitted)} ${words(c.type).toLowerCase()}`).join(', '));

function drawSitemaps(host: HTMLElement, { url, sitemaps }: SitemapAnswer) {
  if (!sitemaps.length) {
    host.replaceChildren(messageBox({ title: 'No sitemap submitted', text: `Submit sends ${url} to Google.` }));
    return;
  }
  host.replaceChildren(...sitemaps.map((s) => {
    const box = el('div', `sitemap${s.parent ? ' sitemap-inside' : ''}`);
    box.append(el('strong', '', s.path), facts([
      ['Status', sitemapStatus(s)],
      ['Last submitted', s.lastSubmitted && moment(s.lastSubmitted)],
      ['Last read', s.lastDownloaded && moment(s.lastDownloaded)],
      ['URLs listed', listed(s)],
    ]));
    return box;
  }));
}

function sitemapCard() {
  const host = $('sitemaps');
  // a site without a sitemap has no card
  if (!host) return;
  const submit = $<HTMLButtonElement>('sitemap-submit');
  const show = (answer: SitemapAnswer) => {
    drawSitemaps(host, answer);
    submit.textContent = answer.sitemaps.some((s) => s.path === answer.url) ? 'Submit again' : 'Submit sitemap';
    submit.disabled = false;
  };
  const load = async () => {
    host.replaceChildren(el('p', 'note', 'Loading'));
    try {
      show(await call<SitemapAnswer>(sitemapsUrl()));
    } catch (err) {
      const f = failureOf(err);
      host.replaceChildren(messageBox(failureMessage(f, SOURCE), f.code === 'unconfigured' ? undefined : load));
    }
  };
  submit.addEventListener('click', async () => {
    submit.disabled = true;
    try {
      show(await call<SitemapAnswer>(sitemapsUrl(), { method: 'POST' }));
      toast('Sitemap submitted to Google', 'success');
    } catch (err) {
      submit.disabled = false;
      toast(`Sitemap not submitted. ${failureMessage(failureOf(err), SOURCE).text}`, 'error');
    }
  });
  load();
}

// ---- url inspection
let prefilled = '';
/** keeps the inspection input on the filtered page until something else is typed */
function prefill(page = '') {
  const input = $<HTMLInputElement>('inspect-url');
  if (page === prefilled) return;
  if (page || input.value === prefilled) input.value = page;
  prefilled = page;
}

function inspectCard() {
  $('inspect').addEventListener('submit', (e) => {
    e.preventDefault();
    inspectInto($('inspection'), $<HTMLInputElement>('inspect-url').value, $<HTMLButtonElement>('inspect-ask'));
  });
}

export function start() {
  const codes: Record<string, string> = JSON.parse($('countries').dataset.codes!);
  googleView<SearchReport>({
    board: $('board'),
    source: SOURCE,
    endpoint: '/api/admin/search-console',
    filters: {
      query: { label: 'Query' },
      page: { label: 'Page' },
      country: { label: 'Country', show: (v) => place(v, codes[v]) },
      device: { label: 'Device', show: words },
      appearance: { label: 'Appearance', show: words },
    },
    options: { metric: 'clicks' },
    draw,
    empty,
    chipLinks: (view) => {
      const { page } = view.filters;
      prefill(page);
      // the pages view covers the main site
      if (!page || pageSite()) return [];
      const link = el('a', '', 'Open in Pages');
      link.href = `/admin/analytics/pages${rangeHash(view.range, { path: page })}`;
      return [link];
    },
  });
  sitemapCard();
  inspectCard();
}
