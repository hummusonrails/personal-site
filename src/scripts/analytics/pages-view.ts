// every page with its search console and google analytics and first-party numbers and one page in detail
import type {
  Failed, GoogleNotes, PageDetail, PageList, PageRow, SearchDays, Settled, SiteDays, SiteSource,
} from '../../lib/google/pages-report';
import {
  button, compactOr, dur, el, fmtDay, lineChart, nf, parseYmd, pct, rangeHash, rankList, saveCsv, share, signed, tile, ymd,
  type TileDef,
} from './desk-kit';
import { pageHref } from './desk-links';
import { inspectInto } from './google-inspect';
import { failureMessage, fill, googleView, messageBox, tabs, type GoogleRange } from './google-view';

type SourceKey = 'search' | 'google' | 'site';
const SOURCES: { key: SourceKey; name: string; heading: string }[] = [
  { key: 'search', name: 'Search Console', heading: 'Google Search' },
  { key: 'google', name: 'Google Analytics', heading: 'Google Analytics' },
  { key: 'site', name: 'First-party analytics', heading: 'This site' },
];

interface Column {
  key: string;
  source: SourceKey;
  label: string;
  /** column name in the csv file */
  csv: string;
  value: (row: PageRow) => number | null | undefined;
  show: (v: number) => string;
  /** number in the csv file */
  raw?: (v: number) => string;
  /** the period before for the column that is compared */
  previous?: (row: PageRow) => number | null | undefined;
  /** first click sorts lowest first */
  low?: boolean;
}
const COLUMNS: Column[] = [
  { key: 'clicks', source: 'search', label: 'Clicks', csv: 'Google Search clicks', value: (r) => r.search?.clicks, show: compactOr, previous: (r) => r.search?.previous },
  { key: 'impressions', source: 'search', label: 'Impressions', csv: 'Google Search impressions', value: (r) => r.search?.impressions, show: compactOr },
  { key: 'position', source: 'search', label: 'Position', csv: 'Google Search position', value: (r) => r.search?.position, show: (v) => v.toFixed(1), raw: (v) => v.toFixed(1), low: true },
  { key: 'gaViews', source: 'google', label: 'Views', csv: 'Google Analytics views', value: (r) => r.google?.views, show: compactOr, previous: (r) => r.google?.previous },
  { key: 'gaUsers', source: 'google', label: 'Users', csv: 'Google Analytics users', value: (r) => r.google?.users, show: compactOr },
  { key: 'visitors', source: 'site', label: 'Visitors', csv: 'This site visitors', value: (r) => r.site?.visitors, show: compactOr },
  { key: 'views', source: 'site', label: 'Views', csv: 'This site views', value: (r) => r.site?.views, show: compactOr, previous: (r) => r.site?.previous },
  { key: 'time', source: 'site', label: 'Time on page', csv: 'This site seconds on page', value: (r) => r.site?.time, show: dur, raw: (v) => String(Math.round(v / 1000)) },
];
const TOP = 50;
const LIST = 'pages';
const PREVIOUS = 'previous period';

const failed = <T>(s: Settled<T>): s is Failed => typeof s === 'object' && s !== null && 'failure' in s;
const longDay = (day: string) => fmtDay(parseYmd(day), true);

/** says which days a source covers when that is not the whole range */
function daysNote(name: string, days: { first: string | null; last?: string | null }, range: GoogleRange): string | null {
  const { first, last } = days;
  if (!first) return `${name} has no data for this site yet.`;
  const late = first > range.from, early = !!last && last < range.to;
  if (late && early) return `${name} has data from ${longDay(first)} to ${longDay(last!)}.`;
  if (late) return `${name} has data from ${longDay(first)}.`;
  return early ? `${name} has data through ${longDay(last!)}.` : null;
}
const covers = (days: { first: string | null; last?: string | null }, range: GoogleRange) =>
  !!days.first && days.first <= range.to && (!days.last || days.last >= range.from);

function googleNotes(notes: GoogleNotes): string[] {
  return [
    ...(notes.hasOther ? ['Google Analytics grouped its least visited pages together, so some are missing.'] : []),
    ...(notes.thresholded ? ['Google Analytics left out rows that could identify someone.'] : []),
  ];
}

/** keeps a spreadsheet from reading a title as a formula */
const csvText = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function start(board: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const scroller = board.closest<HTMLElement>('.cms-content');
  const find = $<HTMLInputElement>('find');
  const chosenTabs = new Map<string, string>();
  /** path of the page on screen with nothing for the list and null before the first report */
  let shown: string | null = null;
  let listScroll = 0;
  let inspected = '';
  let list: PageList | null = null;

  const view = googleView<PageList | PageDetail>({
    board, source: 'Pages', endpoint: '/api/admin/page-performance', filters: {}, options: { path: '' }, draw,
  });
  const shared = view.params;
  view.params = () => {
    const p = shared();
    if (view.option('path')) p.set('path', view.option('path'));
    p.set('tz', zone);
    return p;
  };
  const hashOf = (path?: string) => rangeHash(view.range, path ? { path } : {});

  find.addEventListener('input', () => { if (list) table(list); });

  function draw(r: PageList | PageDetail) {
    const path = 'pages' in r ? '' : r.path;
    const from = shown;
    if (from === '' && path) listScroll = scroller?.scrollTop ?? 0;
    $('list').hidden = !!path;
    $('detail').hidden = !path;
    if ('pages' in r) drawList(r); else drawDetail(r);
    shown = path;
    if (from === null || from === path) return;
    scroller?.scrollTo(0, path ? 0 : listScroll);
    const target = path
      ? $('page-path')
      : [...board.querySelectorAll<HTMLElement>('[data-path]')].find((a) => a.dataset.path === from);
    target?.focus({ preventScroll: true });
  }

  // ---- list
  const has = (r: PageList, key: SourceKey) => {
    const s: Settled<SearchDays | GoogleNotes | SiteDays> = r[key];
    return !failed(s) && (!('first' in s) || covers(s, r.range));
  };

  function drawList(r: PageList) {
    list = r;
    const notes: HTMLElement[] = [];
    for (const { key, name } of SOURCES) {
      const s: Settled<SearchDays | GoogleNotes | SiteDays> = r[key];
      if (failed(s)) {
        const m = failureMessage(s.failure, name);
        const off = s.failure.code === 'unconfigured';
        notes.push(messageBox(off ? m : { title: `${name} did not load`, text: m.text }, off ? undefined : view.reload));
        continue;
      }
      const lines = 'first' in s ? [daysNote(name, s, r.range)] : googleNotes(s);
      for (const line of lines) if (line) notes.push(el('p', 'note', line));
    }
    $('notes').hidden = !notes.length;
    $('notes').replaceChildren(...notes);
    $('pages-card').hidden = !SOURCES.some((s) => has(r, s.key));
    table(r);
  }

  function sorted(r: PageList, columns: Column[]) {
    const picked = view.lists.sort.get(LIST);
    const by = columns.find((c) => c.key === picked?.col)
      ?? ['views', 'gaViews', 'clicks'].map((k) => columns.find((c) => c.key === k)).find(Boolean);
    const low = by?.key === picked?.col && !!picked?.low;
    const text = find.value.trim().toLowerCase();
    const rows = r.pages.filter((p) => !text || p.path.toLowerCase().includes(text) || p.title?.toLowerCase().includes(text));
    if (by) {
      // pages without the number stay at the end in both directions
      rows.sort((a, b) => {
        const x = by.value(a) ?? null, y = by.value(b) ?? null;
        if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
        return (x - y) * (low ? 1 : -1);
      });
    }
    return { rows, by, low };
  }

  function table(r: PageList) {
    const columns = COLUMNS.filter((c) => has(r, c.source));
    const { rows, by, low } = sorted(r, columns);
    const total = r.pages.length;
    $('count').textContent = rows.length === total ? `${nf.format(total)} ${total === 1 ? 'page' : 'pages'}` : `${nf.format(rows.length)} of ${nf.format(total)} pages`;
    const host = $('table');
    if (!rows.length) {
      host.replaceChildren(el('div', 'empty', total ? `No page matches ${find.value.trim()}` : 'No page has numbers in this range'));
      return;
    }
    const open = view.lists.expanded.has(LIST);
    const starts = new Set(SOURCES.map((s) => columns.find((c) => c.source === s.key)?.key));
    const edge = (c: Column) => (starts.has(c.key) ? ' edge' : '');

    const t = el('table', 'rows compare');
    t.style.setProperty('--columns', String(columns.length));
    const widths = el('colgroup');
    widths.append(el('col', 'page-col'), ...columns.map(() => el('col', 'num-col')));
    const groups = el('tr');
    const corner = el('td', 'key');
    groups.append(corner);
    for (const s of SOURCES) {
      const span = columns.filter((c) => c.source === s.key).length;
      if (!span) continue;
      const th = el('th', 'group edge', s.heading);
      th.colSpan = span;
      th.scope = 'colgroup';
      groups.append(th);
    }
    const head = el('tr');
    const first = el('th', 'key', 'Page');
    first.scope = 'col';
    head.append(first);
    for (const c of columns) {
      const th = el('th', `num${edge(c)}`);
      th.scope = 'col';
      const active = c === by;
      if (active) th.setAttribute('aria-sort', low ? 'ascending' : 'descending');
      th.append(button('sort', c.label, () => {
        view.lists.sort.set(LIST, { col: c.key, low: active ? !low : !!c.low });
        table(r);
        host.querySelector<HTMLElement>(`[data-column="${c.key}"]`)?.focus({ preventScroll: true });
      }));
      th.querySelector('button')!.dataset.column = c.key;
      head.append(th);
    }
    const thead = el('thead');
    thead.append(groups, head);

    const body = el('tbody');
    for (const row of open ? rows : rows.slice(0, TOP)) {
      const tr = el('tr');
      const key = el('td', 'key');
      const link = el('a', 'label', row.path);
      link.href = hashOf(row.path);
      link.dataset.path = row.path;
      key.append(link);
      if (row.title) key.append(el('span', 'sub', row.title));
      key.title = [row.path, row.title].filter(Boolean).join('\n');
      tr.append(key, ...columns.map((c) => cell(row, c, edge(c))));
      tr.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('a') || getSelection()?.toString()) return;
        location.hash = hashOf(row.path);
      });
      body.append(tr);
    }
    t.append(widths, thead, body);
    const wrap = el('div', 'table-wrap');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Numbers for every page');
    wrap.append(t);
    const scrolled = host.querySelector('.table-wrap')?.scrollLeft ?? 0;

    const foot = el('div', 'list-foot');
    foot.append(rows.length > TOP
      ? button('', open ? `Show top ${TOP}` : `Show all ${nf.format(rows.length)}`, () => {
        if (open) view.lists.expanded.delete(LIST); else view.lists.expanded.add(LIST);
        table(r);
      })
      : el('span'));
    foot.append(button('', 'Download CSV', () => saveCsv(LIST, [
      ['Page', 'Title', ...columns.map((c) => c.csv)],
      ...rows.map((row) => [csvText(row.path), csvText(row.title ?? ''), ...columns.map((c) => {
        const v = c.value(row) ?? null;
        return v === null ? '' : (c.raw ?? String)(v);
      })]),
    ])));
    host.replaceChildren(wrap, foot);
    wrap.scrollLeft = scrolled;
  }

  function cell(row: PageRow, c: Column, edge: string) {
    const v = c.value(row) ?? null;
    const td = el('td', `num${edge}`);
    if (v === null) {
      td.setAttribute('aria-label', 'No data');
      return td;
    }
    td.append(el('span', 'value', c.show(v)));
    const before = c.previous?.(row) ?? null;
    if (before === null) return td;
    td.title = `${c.show(before)} in the ${PREVIOUS}`;
    const change = pct(v, before);
    if (change) td.append(el('span', `change ${change > 0 ? 'up' : 'down'}`, signed(change)));
    return td;
  }

  // ---- one page
  interface Card<T> {
    source: (typeof SOURCES)[number];
    data: Settled<T>;
    range: GoogleRange;
    /** days with data where the source reports them */
    days?: { first: string | null; last?: string | null; firstIncomplete?: string | null };
    notes?: string[];
    figures: (data: T) => TileDef[];
    main: { label: string; points: (data: T) => { day: string; value: number }[]; compared: (data: T) => boolean };
  }

  function sourceCard<T>({ source, data, range, days, notes = [], figures, main }: Card<T>) {
    const body = $(`source-${source.key}`).querySelector<HTMLElement>('[data-body]')!;
    if (failed(data)) {
      const retry = data.failure.code === 'unconfigured' ? undefined : view.reload;
      body.replaceChildren(messageBox(failureMessage(data.failure, source.name), retry));
      return;
    }
    const lines = [days && daysNote(source.name, days, range), ...notes].filter(Boolean).map((line) => el('p', 'note', line!));
    if (days && !covers(days, range)) { body.replaceChildren(...lines); return; }
    const tiles = el('div', 'figures');
    tiles.append(...figures(data).map((f) => tile(f, `the ${PREVIOUS}`)));
    const legend = el('div', 'legend'), chart = el('div', 'chart chart-sm');
    body.replaceChildren(tiles, legend, chart, ...lines);
    const points = main.points(data);
    const line = (from: string, to: string) => {
      const f = fill(from, to, points, (p) => p.value);
      // days a source has no numbers for stay open instead of reading as zero
      const known = f.days.map(ymd).map((d) => !days || (d >= days.first! && (!days.last || d <= days.last)));
      return { days: f.days, values: f.values.map((v, i) => (known[i] ? v : null)) };
    };
    const now = line(range.from, range.to), before = line(range.prevFrom, range.prevTo);
    const open = days?.firstIncomplete;
    lineChart(chart, legend, view.tip, {
      days: now.days, current: now.values, prevDays: before.days, previous: main.compared(data) ? before.values : null,
      label: main.label, name: main.label.toLowerCase(), title: `${main.label} in ${source.name}`,
      empty: `No ${main.label.toLowerCase()} in this range`,
      openFrom: open && open <= range.to ? now.days.findIndex((d) => ymd(d) >= open) : undefined,
    });
  }

  const count = (label: string, now: number, before: number | undefined): TileDef =>
    ({ label, value: compactOr(now), delta: before === undefined ? null : pct(now, before), good: true });
  const time = (label: string, ms: number | null, before: number | null | undefined): TileDef =>
    ({ label, value: ms === null ? 'No data' : dur(ms), delta: ms === null || !before ? null : pct(ms, before), good: true });

  function drawDetail(r: PageDetail) {
    const { range, path, search, google, site } = r;
    $<HTMLAnchorElement>('back').href = hashOf() || '#';
    $('page-path').textContent = path;
    $('page-title').textContent = r.title ?? '';
    $('page-title').hidden = !r.title;
    const link = $<HTMLAnchorElement>('open-page');
    const href = pageHref(path);
    link.hidden = !href;
    if (href) link.href = href;
    $<HTMLAnchorElement>('open-search').href = `/admin/analytics/search${rangeHash(view.range, { 'f.page': path })}`;
    $<HTMLAnchorElement>('open-google').href = `/admin/analytics/google${rangeHash(view.range, { 'f.page': path })}`;

    sourceCard({
      source: SOURCES[0], data: search, range, days: failed(search) ? undefined : search,
      figures: ({ current: c, previous: p }) => [
        count('Clicks', c.clicks, p?.clicks),
        count('Impressions', c.impressions, p?.impressions),
        {
          label: 'CTR', value: c.impressions ? share(c.ctr) : 'No data', good: true,
          delta: c.impressions && p?.impressions ? c.ctr - p.ctr : null, unit: (v) => `${(v * 100).toFixed(1)} pts`,
        },
        {
          label: 'Position', value: c.position === null ? 'No data' : c.position.toFixed(1), good: false,
          delta: c.position === null || p?.position == null ? null : c.position - p.position, unit: (v) => v.toFixed(1),
        },
      ],
      main: { label: 'Clicks', points: (d) => d.days.map((x) => ({ day: x.day, value: x.clicks })), compared: (d) => !!d.previous },
    });
    sourceCard({
      source: SOURCES[1], data: google, range, notes: failed(google) ? [] : googleNotes(google),
      figures: ({ current: c, previous: p }) => [
        count('Views', c.views, p?.views),
        count('Users', c.users, p?.users),
        time('Engagement per user', c.engagement === null ? null : c.engagement * 1000, p?.engagement == null ? null : p.engagement * 1000),
      ],
      main: { label: 'Views', points: (d) => d.days.map((x) => ({ day: x.day, value: x.views })), compared: (d) => !!d.previous },
    });
    sourceCard({
      source: SOURCES[2], data: site, range, days: failed(site) ? undefined : site,
      figures: ({ current: c, previous: p }) => [
        count('Views', c.views, p?.views),
        count('Visitors', c.visitors, p?.visitors),
        time('Time on page', c.time, p?.time),
      ],
      main: { label: 'Views', points: (d) => d.days.map((x) => ({ day: x.day, value: x.views })), compared: (d) => !!d.previous },
    });

    $('queries-card').hidden = failed(search) || !covers(search, range);
    if (!failed(search)) {
      rankList($('queries'), view.lists, {
        name: 'page-queries', rows: search.queries, head: 'Query', empty: 'No queries for this page in this range',
        label: (q) => q.query, bar: (q) => q.clicks,
        cols: [
          { label: 'Clicks', value: (q) => nf.format(q.clicks), num: (q) => q.clicks },
          { label: 'Impressions', value: (q) => nf.format(q.impressions), num: (q) => q.impressions },
          { label: 'CTR', value: (q) => share(q.ctr), num: (q) => q.ctr, wide: true },
          { label: 'Position', value: (q) => q.position.toFixed(1), num: (q) => q.position, low: true },
        ],
      });
    }
    $('ga-card').hidden = failed(google);
    if (!failed(google)) {
      rankList($('ga-sources'), view.lists, {
        name: 'page-google-sources', rows: google.sources, head: 'Source / medium', empty: 'No views in this range',
        label: (s) => s.source, sub: (s) => s.channel, bar: (s) => s.views,
        cols: [
          { label: 'Views', value: (s) => nf.format(s.views), num: (s) => s.views },
          { label: 'Users', value: (s) => nf.format(s.users), num: (s) => s.users },
        ],
      });
    }
    $('site-card').hidden = failed(site) || !covers(site, range);
    if (!failed(site)) {
      tabs($('site-card'), chosenTabs, (tab, body) => {
        const hosts = tab === 'referrers';
        rankList<SiteSource>(body, view.lists, {
          name: `page-${tab}`, rows: hosts ? site.referrers : site.channels, head: hosts ? 'Referrer' : 'Channel',
          empty: hosts ? 'No visits from other sites in this range' : 'No visits in this range',
          label: (s) => s.key, sub: hosts ? (s) => s.channel : undefined, bar: (s) => s.visitors,
          cols: [
            { label: 'Visitors', value: (s) => nf.format(s.visitors), num: (s) => s.visitors },
            { label: 'Views', value: (s) => nf.format(s.views), num: (s) => s.views },
          ],
        });
      });
    }

    $('index-card').hidden = failed(search) && search.failure.code === 'unconfigured';
    if (inspected !== path) {
      // a late answer for another page lands in the element this replaces
      inspected = path;
      const answer = el('div');
      const ask = button('action', 'Check index status', () => { void inspectInto(answer, path, ask); });
      $('index').replaceChildren(ask, answer);
    }
  }
}
