// Analytics desk client: fetches one report per range and filter set, then
// draws every panel from it. Ported from the Kindled desk; mounted by
// pages/admin/analytics.astro, and `start` returns a function that tears
// everything down.

import { pageHref, webHref } from './desk-links';
import {
  addDays, carryRange, compact, compactOr, country, cssVar, day0, dur, el, flag, fmtDay, language, lineChart, listState, nf, niceMax,
  pad, parseYmd, pct, rankList, signed, svgEl, tile, tooltip, ymd, type Col as RankCol, type TileDef,
} from './desk-kit';
import { IGNORE_KEY } from './track';

// Mirror GITHUB_REF and PROFILE_REF in lib/analytics/report.ts, the tags on
// links to the site from the GitHub profile and from greenberg.md.
const GITHUB_REF = 'github-profile';
const PROFILE_REF = 'greenberg.md';

type Row = { key: string; visitors: number; views: number; [k: string]: unknown };
type Point = { t: string; visitors: number; views: number };
type Summary = { visitors: number; views: number; bounces: number; engaged_ms: number };
type Report = {
  range: { from: string; to: string; hourly: boolean };
  firstHit: string | null;
  live: number;
  summary: { current: Summary; previous: Summary };
  series: { current: Point[]; previous: Point[] };
  growth: { weeks: Point[]; months: Point[]; weekToDate: Point; monthToDate: Point };
  github: {
    firstHit: string | null; summary: { current: Point; previous: Point }; series: { current: Point[]; previous: Point[] };
    clicks: { current: Point; previous: Point };
  };
  profile: {
    firstHit: string | null; summary: { current: Record<string, number>; previous: Record<string, number> };
    series: { current: Point[]; previous: Point[] }; clicks: { current: Point; previous: Point };
    [list: string]: unknown;
  };
  [panel: string]: unknown;
};

export function start(board: HTMLElement): () => void {
  // The owner's browser never counts itself on the public site.
  try { localStorage.setItem(IGNORE_KEY, '1'); } catch { /* private mode */ }

  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  // Earliest data on record; updated from each report's first hit.
  let EPOCH = new Date(2026, 0, 1);
  const FILTER_LABEL: Record<string, string> = {
    page: 'Page', ref: 'Referrer', channel: 'Channel', country: 'Country', region: 'Region', city: 'City',
    source: 'UTM source', medium: 'UTM medium', campaign: 'UTM campaign', content: 'UTM content', term: 'UTM term',
    device: 'Device', browser: 'Browser', os: 'OS', lang: 'Language',
  };

  // ---- state, kept in the URL hash so a reload or bookmark returns to the same view
  const state = {
    range: '30d', from: '', to: '', metric: 'visitors' as 'visitors' | 'views', ghMetric: 'views' as 'visitors' | 'views',
    gmMetric: 'views' as 'visitors' | 'views',
    filters: {} as Record<string, string>,
    tabs: {} as Record<string, string>,
  };
  const readHash = () => {
    const h = new URLSearchParams(location.hash.slice(1));
    state.range = h.get('range') || '30d';
    state.from = h.get('from') || '';
    state.to = h.get('to') || '';
    state.metric = h.get('metric') === 'views' ? 'views' : 'visitors';
    state.ghMetric = h.get('gh') === 'visitors' ? 'visitors' : 'views';
    state.gmMetric = h.get('gm') === 'visitors' ? 'visitors' : 'views';
    state.filters = {};
    for (const k of Object.keys(FILTER_LABEL)) { const v = h.get(`f.${k}`); if (v) state.filters[k] = v; }
  };
  const writeHash = () => {
    const h = new URLSearchParams({ range: state.range });
    if (state.range === 'custom') { h.set('from', state.from); h.set('to', state.to); }
    if (state.metric !== 'visitors') h.set('metric', state.metric);
    if (state.ghMetric !== 'views') h.set('gh', state.ghMetric);
    if (state.gmMetric !== 'views') h.set('gm', state.gmMetric);
    for (const [k, v] of Object.entries(state.filters)) h.set(`f.${k}`, v);
    history.replaceState(null, '', `#${h}`);
    carryRange(state);
  };

  // ---- dates
  const keyOf = (d: Date, hourly: boolean) => `${ymd(d)}T${hourly ? pad(d.getHours()) : '00'}`;

  function window_(): { from: Date; to: Date; label: string } {
    const now = new Date();
    const today = day0(now);
    switch (state.range) {
      case 'today': return { from: today, to: now, label: 'Today so far' };
      case 'yesterday': return { from: addDays(today, -1), to: today, label: fmtDay(addDays(today, -1), true) };
      case '7d': return { from: addDays(today, -6), to: now, label: 'Last 7 days' };
      case '90d': return { from: addDays(today, -89), to: now, label: 'Last 90 days' };
      case '12m': return { from: new Date(today.getFullYear(), today.getMonth() - 11, 1), to: now, label: 'Last 12 months' };
      case 'all': return { from: EPOCH, to: now, label: `Since ${fmtDay(EPOCH, true)}` };
      case 'custom': {
        if (state.from && state.to) {
          const from = parseYmd(state.from);
          const to = addDays(parseYmd(state.to), 1);
          if (to > from) return { from, to: to > now ? now : to, label: `${fmtDay(from, true)} to ${fmtDay(parseYmd(state.to), true)}` };
        }
        state.range = '30d';
        return window_();
      }
      default: return { from: addDays(today, -29), to: now, label: 'Last 30 days' };
    }
  }

  // The comparison period is the same window moved back by its own length in calendar days,
  // so "today until 3pm" compares with "yesterday until 3pm".
  const shiftDays = (from: Date, to: Date) => Math.max(1, Math.round((day0(addDays(to, to.getTime() === day0(to).getTime() ? 0 : 1)).getTime() - from.getTime()) / 86400_000));
  const back = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, d.getHours(), d.getMinutes(), d.getSeconds());

  // Buckets the series is drawn on, zero-filled, so empty days still take up their space.
  function buckets(from: Date, to: Date, hourly: boolean) {
    const out: Date[] = [];
    for (let d = new Date(from); d < to; d = hourly ? new Date(d.getTime() + 3600_000) : addDays(d, 1)) out.push(d);
    return out;
  }

  // ---- tooltip
  const tip = tooltip($('tip'));
  const showTip = tip.show;
  const hideTip = tip.hide;

  // ---- stat tiles
  function tiles(cur: Summary, prev: Summary, prevLabel: string) {
    const host = $('tiles');
    host.replaceChildren();
    const ppv = (s: Summary) => (s.visitors ? s.views / s.visitors : 0);
    const bounce = (s: Summary) => (s.visitors ? s.bounces / s.visitors : 0);
    const defs: TileDef[] = [
      { label: 'Visitors', value: compactOr(cur.visitors), delta: pct(cur.visitors, prev.visitors), good: true },
      { label: 'Page views', value: compactOr(cur.views), delta: pct(cur.views, prev.views), good: true },
      { label: 'Pages per visitor', value: ppv(cur).toFixed(2), delta: pct(ppv(cur), ppv(prev)), good: true },
      { label: 'Single-page visits', value: `${Math.round(bounce(cur) * 100)}%`, delta: prev.visitors ? bounce(cur) - bounce(prev) : null, good: false, pp: true },
      { label: 'Time on page', value: dur(cur.engaged_ms), delta: pct(cur.engaged_ms, prev.engaged_ms), good: true },
    ];
    host.append(...defs.map((d) => tile(d, prevLabel)));
  }

  // ---- trend line with previous period
  function trend(r: Report, from: Date, to: Date) {
    $('trend-title').textContent = state.metric === 'visitors' ? 'Visitors' : 'Page views';
    line($('trend'), $('trend-legend'), r.series, state.metric, r.range.hourly, from, to, {
      name: state.metric === 'visitors' ? 'visitors' : 'views', title: $('trend-title').textContent!, empty: 'No visits in this range yet.',
    });
  }

  function line(
    host: HTMLElement, legend: HTMLElement, series: { current: Point[]; previous: Point[] }, m: 'visitors' | 'views',
    hourly: boolean, from: Date, to: Date, words: { name: string; title: string; empty: string },
  ) {
    const days = buckets(from, to, hourly);
    const n0 = shiftDays(from, to);
    const prevDays = days.map((d) => back(d, n0));
    const index = (pts: Point[]) => new Map(pts.map((p) => [p.t, p]));
    const ci = index(series.current), pi = index(series.previous);
    lineChart(host, legend, tip, {
      ...words, hourly, days, prevDays, label: window_().label,
      current: days.map((d) => ci.get(keyOf(d, hourly))?.[m] ?? 0),
      previous: prevDays.map((d) => pi.get(keyOf(d, hourly))?.[m] ?? 0),
    });
  }

  // ---- GitHub profile views, which the site filters never touch
  function github(r: Report, from: Date, to: Date, prevLabel: string) {
    const g = r.github;
    const m = state.ghMetric;
    const { current: c, previous: p } = g.summary;
    const k = g.clicks;
    const clicked = tile({ label: 'Clicked through to the site', value: compactOr(k.current.visitors), delta: pct(k.current.visitors, k.previous.visitors), good: true }, prevLabel);
    if (k.current.visitors) {
      const go = el('button', 'tile-link', 'Filter the desk to these visitors') as HTMLButtonElement;
      go.type = 'button';
      go.addEventListener('click', () => {
        state.filters = { source: GITHUB_REF };
        load();
        board.scrollIntoView({ behavior: 'smooth' });
      });
      clicked.append(go);
    }
    $('gh-tiles').replaceChildren(
      tile({ label: 'Profile views', value: compactOr(c.views), delta: pct(c.views, p.views), good: true }, prevLabel),
      tile({ label: 'Viewers', value: compactOr(c.visitors), delta: pct(c.visitors, p.visitors), good: true }, prevLabel),
      clicked,
    );
    const since = g.firstHit ? new Date(g.firstHit) : null;
    line($('gh-trend'), $('gh-legend'), g.series, m, r.range.hourly, from, to, {
      name: m === 'visitors' ? 'viewers' : 'profile views',
      title: m === 'visitors' ? 'GitHub profile viewers' : 'GitHub profile views',
      empty: since ? 'No profile views in this range.' : 'Counting starts with the next visit to github.com/hummusonrails.',
    });
  }

  // ---- greenberg.md, read by agents, crawlers and people; the site filters never touch it
  function profile(r: Report, from: Date, to: Date, prevLabel: string) {
    const g = r.profile;
    const m = state.gmMetric;
    const { current: c, previous: p } = g.summary;
    const k = g.clicks;
    const t = (label: string, key: string) =>
      tile({ label, value: compactOr(c[key]), delta: pct(c[key], p[key]), good: true }, prevLabel);
    const clicked = tile({ label: 'Clicked through to the site', value: compactOr(k.current.visitors), delta: pct(k.current.visitors, k.previous.visitors), good: true }, prevLabel);
    if (k.current.visitors) {
      const go = el('button', 'tile-link', 'Filter the desk to these visitors') as HTMLButtonElement;
      go.type = 'button';
      go.addEventListener('click', () => {
        state.filters = { source: PROFILE_REF };
        load();
        board.scrollIntoView({ behavior: 'smooth' });
      });
      clicked.append(go);
    }
    $('gm-tiles').replaceChildren(
      t('Reads', 'views'),
      t('Readers', 'visitors'),
      t('AI assistants', 'assistant'),
      t('AI crawlers', 'crawlers'),
      t('Search engines', 'search'),
      t('Terminals and scripts', 'terminal'),
      t('People in a browser', 'people'),
      tile({ label: 'Time on page (people)', value: dur(c.engaged_ms), delta: pct(c.engaged_ms, p.engaged_ms), good: true }, prevLabel),
      clicked,
    );
    const since = g.firstHit ? new Date(g.firstHit) : null;
    line($('gm-trend'), $('gm-legend'), g.series, m, r.range.hourly, from, to, {
      name: m === 'visitors' ? 'readers' : 'reads',
      title: m === 'visitors' ? 'greenberg.md readers' : 'greenberg.md reads',
      empty: since ? 'No reads in this range.' : 'Counting starts with the next request to greenberg.md.',
    });
  }

  // ---- week over week and month over month
  function growth(kind: 'weeks' | 'months', pts: Point[], soFar: Point) {
    const m = state.metric;
    const now = day0(new Date());
    const periods: Date[] = [];
    if (kind === 'weeks') {
      const monday = addDays(now, -((now.getDay() + 6) % 7));
      for (let i = 12; i >= 0; i--) periods.push(addDays(monday, -7 * i));
    } else {
      for (let i = 12; i >= 0; i--) periods.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
    }
    const idx = new Map(pts.map((p) => [p.t, p]));
    const rows = periods.map((d) => ({ d, v: idx.get(ymd(d)) || { t: ymd(d), visitors: 0, views: 0 } }));
    const name = (d: Date) => kind === 'weeks' ? `Week of ${fmtDay(d)}` : d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const short = (d: Date) => kind === 'weeks' ? fmtDay(d) : d.toLocaleDateString('en-US', { month: 'short' });

    // columns
    const host = $(kind);
    host.replaceChildren();
    const W = host.clientWidth, H = host.clientHeight;
    const pl = 36, pr = 4, pt = 8, pb = 22, iw = W - pl - pr, ih = H - pt - pb;
    const vals = rows.map((r) => r.v[m]);
    const max = niceMax(Math.max(1, ...vals));
    const y = (v: number) => pt + ih - (v / max) * ih;
    const band = iw / rows.length;
    const bw = Math.min(24, band - 4);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${m} by ${kind === 'weeks' ? 'week' : 'month'}` });
    const grid = svgEl('g', { class: 'grid' }), axis = svgEl('g', { class: 'axis' });
    for (let k = 1; k <= 2; k++) {
      grid.append(svgEl('line', { x1: pl, x2: W - pr, y1: y((max / 2) * k), y2: y((max / 2) * k) }));
    }
    for (let k = 0; k <= 2; k++) {
      const t = svgEl('text', { x: pl - 6, y: y((max / 2) * k) + 4, 'text-anchor': 'end' }); t.textContent = compact.format((max / 2) * k); axis.append(t);
    }
    svg.append(grid, svgEl('line', { class: 'baseline', x1: pl, x2: W - pr, y1: y(0), y2: y(0) }), axis);
    rows.forEach((r, i) => {
      const cx = pl + band * i + band / 2;
      const v = r.v[m];
      const h = Math.max(0, y(0) - y(v));
      const last = i === rows.length - 1;
      if (h > 0) {
        const r4 = Math.min(4, h, bw / 2);
        const x0 = cx - bw / 2, y0 = y(v);
        const d = `M${x0},${y(0)}V${y0 + r4}Q${x0},${y0} ${x0 + r4},${y0}H${x0 + bw - r4}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r4}V${y(0)}Z`;
        svg.append(svgEl('path', { class: `col${last ? ' dim' : ''}`, d }));
      }
      if (i % Math.ceil(rows.length / Math.max(1, Math.floor(iw / 56))) === 0 || last) {
        const t = svgEl('text', { x: cx, y: H - 5, 'text-anchor': last ? 'end' : 'middle' }); t.textContent = short(r.d); axis.append(t);
      }
      const hit = svgEl('rect', { x: pl + band * i, y: pt, width: band, height: ih, fill: 'transparent' });
      hit.addEventListener('pointermove', (e) => {
        const unit = kind === 'weeks' ? 'week' : 'month';
        const prevV = last ? soFar[m] : i ? rows[i - 1].v[m] : null;
        const ch = prevV === null ? null : pct(v, prevV);
        showTip(e.clientX, e.clientY, `${name(r.d)}${last ? ' (so far)' : ''}`, [
          { color: cssVar(board, '--series'), value: nf.format(v), label: m === 'visitors' ? 'visitors' : 'page views' },
          ...(ch === null ? [] : [{ value: signed(ch), label: last ? `vs same point last ${unit}` : `vs ${unit} before` }]),
        ]);
      });
      hit.addEventListener('pointerleave', hideTip);
      svg.append(hit);
    });
    host.append(svg);

    // table, newest first
    const table = el('table', 'growth');
    const head = el('tr');
    for (const h of [kind === 'weeks' ? 'Week' : 'Month', 'Visitors', 'Change', 'Page views', 'Change']) head.append(el('th', '', h));
    const thead = el('thead');
    thead.append(head);
    table.append(thead);
    const body = el('tbody');
    [...rows].reverse().forEach((r, j) => {
      const i = rows.length - 1 - j;
      const prevR = j === 0 ? soFar : i ? rows[i - 1].v : null;
      const tr = el('tr', j === 0 ? 'current' : '');
      const td = el('td', '', name(r.d));
      if (j === 0) td.append(el('span', 'so-far', `so far, vs same point last ${kind === 'weeks' ? 'week' : 'month'}`));
      tr.append(td);
      for (const k of ['visitors', 'views'] as const) {
        tr.append(el('td', '', nf.format(r.v[k])));
        const c = prevR ? pct(r.v[k], prevR[k]) : null;
        tr.append(el('td', c === null ? '' : c > 0 ? 'up' : c < 0 ? 'down' : '', c === null ? (prevR && r.v[k] ? 'new' : '') : signed(c)));
      }
      body.append(tr);
    });
    table.append(body);
    $(`${kind}-table`).replaceChildren(table);
  }

  // ---- ranked lists
  type Col = RankCol<Row>;
  type ListDef = {
    rows: (r: Report) => Row[];
    filter?: string | ((row: Row) => Record<string, string>);
    label: (row: Row) => string;
    sub?: (row: Row) => string;
    href?: (row: Row) => string | null;
    cols?: Col[];
    title?: (row: Row) => string;
    empty?: string;
  };
  // A visit row from the report's source and landing page lists.
  const landed = (x: Row) => [x.campaign, `→ ${x.landing}`].filter(Boolean).join(' · ');
  const visitFilter = (x: Row) => ({
    ...(x.refHost ? { ref: String(x.refHost) } : { source: String(x.source) }),
    ...(x.campaign ? { campaign: String(x.campaign) } : {}),
  });
  const views = (label: string): Col => ({ label, value: (r) => nf.format(r.views) });
  const visitorsCol: Col = { label: 'Visitors', value: (r) => nf.format(r.visitors) };
  const gh = (r: Report) => r.github as unknown as Record<string, Row[]>;
  const named = (k: string, names: Record<string, string>) => (k === '(none)' ? 'Not reported' : names[k] || k);
  const ghCols: Col[] = [{ label: 'Viewers', value: (r) => nf.format(r.visitors) }, views('Views')];
  const ghEmpty = 'No profile views in this range.';
  const gm = (r: Report) => r.profile as unknown as Record<string, Row[]>;
  const gmCols: Col[] = [{ label: 'Readers', value: (r) => nf.format(r.visitors) }, views('Reads')];
  const gmEmpty = 'No reads in this range.';
  const FORMATS: Record<string, string> = { md: 'Markdown', html: 'HTML page', llms: 'llms.txt' };
  const LISTS: Record<string, ListDef> = {
    channels: { rows: (r) => r.channels as Row[], filter: 'channel', label: (x) => x.key },
    referrers: {
      rows: (r) => r.referrers as Row[], filter: 'ref', label: (x) => x.key, sub: (x) => String(x.channel || ''),
      href: (x) => (/\./.test(x.key) ? `https://${x.key}` : null),
    },
    referrerUrls: {
      rows: (r) => r.referrerUrls as Row[], label: (x) => x.key, sub: landed, filter: visitFilter,
      href: (x) => (x.link ? webHref(String(x.link)) : null),
    },
    campaigns: {
      rows: (r) => (r.campaigns as Row[]).map((c) => ({ ...c, key: `${c.source} / ${c.medium} / ${c.campaign}` })),
      filter: (x) => Object.fromEntries((['source', 'medium', 'campaign'] as const).map((k) => [k, String(x[k])])),
      label: (x) => x.key,
    },
    source: { rows: (r) => (r.utm as Record<string, Row[]>).source, filter: 'source', label: (x) => x.key },
    medium: { rows: (r) => (r.utm as Record<string, Row[]>).medium, filter: 'medium', label: (x) => x.key },
    campaign: { rows: (r) => (r.utm as Record<string, Row[]>).campaign, filter: 'campaign', label: (x) => x.key },
    content: { rows: (r) => (r.utm as Record<string, Row[]>).content, filter: 'content', label: (x) => x.key },
    term: { rows: (r) => (r.utm as Record<string, Row[]>).term, filter: 'term', label: (x) => x.key },
    countries: {
      rows: (r) => r.countries as Row[], filter: 'country',
      label: (x) => (x.key === '(none)' ? 'Unknown' : `${flag(x.key)}  ${country(x.key)}`),
    },
    regions: {
      rows: (r) => r.regions as Row[], filter: 'region',
      label: (x) => `${flag(String(x.country || ''))}  ${x.key}`, sub: (x) => (x.country ? country(String(x.country)) : ''),
    },
    cities: {
      rows: (r) => r.cities as Row[], filter: 'city',
      label: (x) => `${flag(String(x.country || ''))}  ${x.key}`,
      sub: (x) => [x.region, x.country ? country(String(x.country)) : ''].filter(Boolean).join(', '),
    },
    pages: {
      rows: (r) => r.pages as Row[], filter: 'page', label: (x) => x.key, title: (x) => String(x.title || ''),
      href: (x) => pageHref(x.key), cols: [visitorsCol, views('Views'), { label: 'Time', value: (r) => dur(Number(r.engaged_ms || 0)) }],
    },
    entries: {
      rows: (r) => (r.entries as Row[]).map((e) => ({ ...e, views: e.visitors })), filter: 'page', label: (x) => x.key,
      href: (x) => pageHref(x.key), cols: [{ label: 'Entrances', value: (r) => nf.format(r.visitors) }],
    },
    outbound: {
      rows: (r) => r.outbound as Row[], label: (x) => x.key,
      href: (x) => (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(x.key) ? `https://${x.key}` : null), cols: [visitorsCol, views('Clicks')],
    },
    aiVisits: {
      rows: (r) => (r.ai as Record<string, Row[]>).visits, label: (x) => x.key, sub: landed, filter: visitFilter,
      empty: 'No visits from AI assistants in this range. ChatGPT tags its links with utm_source=chatgpt.com; others send their domain.',
    },
    ghDevices: { rows: (r) => gh(r).devices, label: (x) => named(x.key, {}), cols: ghCols, empty: ghEmpty },
    ghScreens: {
      rows: (r) => gh(r).screens, cols: ghCols, empty: ghEmpty,
      label: (x) => named(x.key, { phone: 'Phone width', tablet: 'Tablet width', laptop: 'Laptop width', large: 'Large screen' }),
      sub: (x) => ({ phone: 'under 544px', tablet: '544 to 1011px', laptop: '1012 to 1439px', large: '1440px and up' } as Record<string, string>)[x.key] || '',
    },
    ghInputs: { rows: (r) => gh(r).inputs, cols: ghCols, empty: ghEmpty, label: (x) => named(x.key, { touch: 'Touchscreen', mouse: 'Mouse or trackpad' }) },
    ghDensity: { rows: (r) => gh(r).density, cols: ghCols, empty: ghEmpty, label: (x) => named(x.key, { '1x': 'Standard', '2x': 'High density (Retina)' }) },
    ghThemes: { rows: (r) => gh(r).themes, cols: [{ label: 'Viewers', value: (r) => nf.format(r.visitors) }], empty: ghEmpty, label: (x) => named(x.key, { dark: 'Dark', light: 'Light' }) },
    gmReaders: { rows: (r) => gm(r).readers, cols: gmCols, empty: gmEmpty, label: (x) => x.key, sub: (x) => String(x.kind || '') },
    gmKinds: { rows: (r) => gm(r).kinds, cols: gmCols, empty: gmEmpty, label: (x) => x.key },
    gmFormats: { rows: (r) => gm(r).formats, cols: gmCols, empty: gmEmpty, label: (x) => FORMATS[x.key] || x.key },
    gmRobots: {
      rows: (r) => gm(r).robots, cols: [{ label: 'Readers', value: (r) => nf.format(r.visitors) }, views('Fetches')],
      empty: 'Nobody fetched robots.txt in this range.', label: (x) => x.key, sub: (x) => String(x.kind || ''),
    },
    gmAgents: { rows: (r) => gm(r).agents, cols: gmCols, empty: gmEmpty, label: (x) => x.key, sub: (x) => String(x.kind || '') },
    gmCountries: {
      rows: (r) => gm(r).countries, cols: gmCols, empty: gmEmpty,
      label: (x) => (x.key === '(none)' ? 'Unknown' : `${flag(x.key)}  ${country(x.key)}`),
    },
    gmCities: {
      rows: (r) => gm(r).cities, cols: gmCols, empty: gmEmpty,
      label: (x) => `${flag(String(x.country || ''))}  ${x.key}`, sub: (x) => (x.country ? country(String(x.country)) : ''),
    },
    gmSources: {
      rows: (r) => gm(r).sources, cols: gmCols, empty: 'No people in this range.', label: (x) => x.key,
      sub: (x) => (x.channel && x.channel !== x.key ? String(x.channel) : ''),
    },
    gmOutbound: {
      rows: (r) => gm(r).outbound, cols: [visitorsCol, views('Clicks')], empty: 'No links followed in this range.', label: (x) => x.key,
      href: (x) => (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(x.key) ? `https://${x.key}` : null),
    },
    gmDevices: { rows: (r) => gm(r).devices, cols: gmCols, empty: 'No people in this range.', label: (x) => x.key },
    gmBrowsers: { rows: (r) => gm(r).browsers, cols: gmCols, empty: 'No people in this range.', label: (x) => x.key },
    gmOs: { rows: (r) => gm(r).os, cols: gmCols, empty: 'No people in this range.', label: (x) => x.key },
    gmLanguages: { rows: (r) => gm(r).languages, cols: gmCols, empty: gmEmpty, label: (x) => `${language(x.key)} (${x.key})` },
    devices: { rows: (r) => r.devices as Row[], filter: 'device', label: (x) => x.key },
    browsers: { rows: (r) => r.browsers as Row[], filter: 'browser', label: (x) => x.key },
    os: { rows: (r) => r.os as Row[], filter: 'os', label: (x) => x.key },
    languages: {
      rows: (r) => r.languages as Row[], filter: 'lang',
      label: (x) => (x.key === '(none)' ? 'Unknown' : `${language(x.key)} (${x.key})`),
    },
  };
  const lists = listState();

  function list(panel: HTMLElement, r: Report) {
    const tabs = [...panel.querySelectorAll<HTMLButtonElement>('[data-tab]')];
    const name = state.tabs[panel.dataset.panel!] || tabs[0].dataset.tab!;
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    const def = LISTS[name];
    const tagged = ['campaigns', 'source', 'medium', 'campaign', 'content', 'term'].includes(name);
    rankList(panel.querySelector<HTMLElement>('[data-body]')!, lists, {
      ...def,
      name,
      rows: def.rows(r) || [],
      cols: def.cols || [visitorsCol, views('Views')],
      bar: (x) => x.visitors,
      empty: def.empty ?? (tagged
        ? 'No tagged visits in this range. Add ?utm_source=…&utm_medium=…&utm_campaign=… to links you share.'
        : 'Nothing here for this range yet.'),
      pick: def.filter
        ? (row) => {
          Object.assign(state.filters, typeof def.filter === 'string' ? { [def.filter]: row.key } : def.filter!(row));
          load();
        }
        : undefined,
    });
  }

  // ---- map (loaded on demand, it carries the world outline)
  let drawMap: ((host: HTMLElement, rows: Row[], hooks: MapHooks) => void) | null = null;
  type MapHooks = { tip: typeof showTip; hide: () => void; pick: (cc: string) => void; name: (cc: string) => string };
  async function map(rows: Row[]) {
    if (!drawMap) drawMap = (await import('./desk-map')).drawMap;
    if (disposed) return;
    drawMap($('map'), rows, {
      tip: showTip, hide: hideTip, name: country,
      pick: (cc) => { state.filters.country = cc; load(); },
    });
  }

  // ---- controls
  function chips() {
    const host = $('chips');
    host.replaceChildren();
    for (const [k, v] of Object.entries(state.filters)) {
      const c = el('span', 'chip');
      c.append(document.createTextNode(`${FILTER_LABEL[k]}: `));
      c.append(el('b', '', k === 'country' && v !== '(none)' ? country(v) : v));
      const x = el('button', '', '×') as HTMLButtonElement;
      x.type = 'button';
      x.setAttribute('aria-label', `Remove filter ${FILTER_LABEL[k]}`);
      x.addEventListener('click', () => { delete state.filters[k]; load(); });
      c.append(x);
      host.append(c);
    }
  }

  function controls() {
    document.querySelectorAll<HTMLButtonElement>('[data-range]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.range === state.range)));
    document.querySelectorAll<HTMLButtonElement>('[data-metric]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.metric === state.metric)));
    document.querySelectorAll<HTMLButtonElement>('[data-gh-metric]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.ghMetric === state.ghMetric)));
    document.querySelectorAll<HTMLButtonElement>('[data-gm-metric]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.gmMetric === state.gmMetric)));
    $('custom').hidden = state.range !== 'custom';
  }

  document.querySelectorAll<HTMLButtonElement>('[data-range]').forEach((b) => b.addEventListener('click', () => {
    state.range = b.dataset.range!;
    if (state.range === 'custom') {
      const fromI = $<HTMLInputElement>('from'), toI = $<HTMLInputElement>('to');
      if (!fromI.value) fromI.value = ymd(addDays(day0(new Date()), -29));
      if (!toI.value) toI.value = ymd(new Date());
      fromI.max = toI.max = ymd(new Date());
      fromI.min = toI.min = ymd(EPOCH);
      controls();
      return;
    }
    load();
  }));
  $('apply').addEventListener('click', () => {
    const f = $<HTMLInputElement>('from').value, t = $<HTMLInputElement>('to').value;
    if (!f || !t) return;
    state.from = f <= t ? f : t;
    state.to = f <= t ? t : f;
    load();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-metric]').forEach((b) => b.addEventListener('click', () => {
    state.metric = b.dataset.metric as 'visitors' | 'views';
    writeHash();
    controls();
    if (last) draw(last.r, last.from, last.to);
  }));
  document.querySelectorAll<HTMLButtonElement>('[data-gh-metric]').forEach((b) => b.addEventListener('click', () => {
    state.ghMetric = b.dataset.ghMetric as 'visitors' | 'views';
    writeHash();
    controls();
    if (last) draw(last.r, last.from, last.to);
  }));
  document.querySelectorAll<HTMLButtonElement>('[data-gm-metric]').forEach((b) => b.addEventListener('click', () => {
    state.gmMetric = b.dataset.gmMetric as 'visitors' | 'views';
    writeHash();
    controls();
    if (last) draw(last.r, last.from, last.to);
  }));
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach((panel) => {
    panel.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((t) => t.addEventListener('click', () => {
      state.tabs[panel.dataset.panel!] = t.dataset.tab!;
      if (last) list(panel, last.r);
    }));
  });

  // ---- load and draw
  let last: { r: Report; from: Date; to: Date } | null = null;
  let seq = 0;
  let disposed = false;

  function draw(r: Report, from: Date, to: Date) {
    const prevLabel = state.range === 'today' ? 'yesterday' : state.range === 'yesterday' ? 'the day before' : 'the previous period';
    tiles(r.summary.current, r.summary.previous, prevLabel);
    trend(r, from, to);
    github(r, from, to, prevLabel);
    profile(r, from, to, prevLabel);
    growth('weeks', r.growth.weeks, r.growth.weekToDate);
    growth('months', r.growth.months, r.growth.monthToDate);
    document.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => list(p, r));
    map((r.countries as Row[]).filter((c) => c.key !== '(none)'));
    $('live-n').textContent = nf.format(r.live);
    const notice = $('notice');
    if (!r.firstHit) {
      notice.hidden = false;
      notice.textContent = 'Tracking is live. The first visits will show up here within seconds of someone opening bengreenberg.dev.';
    } else {
      notice.hidden = true;
      EPOCH = day0(new Date(r.firstHit));
    }
  }

  async function load(quiet = false) {
    writeHash();
    controls();
    chips();
    const { from, to, label } = window_();
    $('range-label').textContent = label;
    const n0 = shiftDays(from, to);
    const p = new URLSearchParams({
      from: from.toISOString(), to: to.toISOString(), tz,
      pfrom: back(from, n0).toISOString(), pto: back(to, n0).toISOString(),
    });
    for (const [k, v] of Object.entries(state.filters)) p.set(k, v);
    const mine = ++seq;
    if (!quiet) board.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch(`/api/admin/analytics?${p}`, { credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 401) { location.reload(); return; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const r = (await res.json()) as Report;
      if (mine !== seq || disposed) return;
      last = { r, from, to };
      draw(r, from, to);
    } catch (err) {
      if (mine !== seq) return;
      const notice = $('notice');
      notice.hidden = false;
      notice.textContent = `Could not load the numbers (${(err as Error).message}). Retrying in a minute.`;
    } finally {
      if (mine === seq) board.setAttribute('aria-busy', 'false');
    }
  }

  let resizeT = 0;
  const onResize = () => {
    clearTimeout(resizeT);
    resizeT = window.setTimeout(() => { if (last) draw(last.r, last.from, last.to); }, 150);
  };
  const onHash = () => { readHash(); load(); };
  const onVisible = () => { if (document.visibilityState === 'visible') load(true); };
  addEventListener('resize', onResize);
  addEventListener('hashchange', onHash);
  // Refresh every 5 minutes while visible: each refresh is ~30 queries on Turso.
  const tick = setInterval(onVisible, 5 * 60_000);
  document.addEventListener('visibilitychange', onVisible);

  readHash();
  load();

  return () => {
    disposed = true;
    clearTimeout(resizeT);
    clearInterval(tick);
    removeEventListener('resize', onResize);
    removeEventListener('hashchange', onHash);
    document.removeEventListener('visibilitychange', onVisible);
    hideTip();
  };
}
