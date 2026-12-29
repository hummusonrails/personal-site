// dates and formatting and charts and ranked lists shared by every analytics view

export const nf = new Intl.NumberFormat('en-US');
export const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

export const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours());
export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtDay = (d: Date, year = false) =>
  d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });

export const dur = (ms: number) => {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${pad(s % 60)}s`;
};
/** relative change or null without anything to compare with */
export const pct = (a: number, b: number) => (b ? (a - b) / b : null);
export const signed = (x: number | null, digits = 0) => {
  if (x === null) return '';
  const size = Math.abs(x * 100).toFixed(digits);
  return `${Number(size) === 0 ? '±' : x > 0 ? '+' : '−'}${size}%`;
};
export const compactOr = (n: number) => (n >= 10000 ? compact.format(n) : nf.format(n));
/** a fraction as a percentage */
export const share = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;

export const flag = (cc: string) => /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '';
export const country = (cc: string) => { try { return regionNames.of(cc) || cc; } catch { return cc; } };
export const language = (l: string) => { try { return languageNames.of(l) || l; } catch { return l; } };

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
export const svgEl = (tag: string, attrs: Record<string, string | number> = {}) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
export const button = (cls: string, text: string, onClick: () => void) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

/** the cross at the end of a filter chip */
export const removeButton = (label: string, onClick: () => void) => {
  const b = button('', '', onClick);
  b.setAttribute('aria-label', label);
  const icon = svgEl('svg', { viewBox: '0 0 24 24', width: 14, height: 14, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'aria-hidden': 'true' });
  icon.append(svgEl('path', { d: 'M6 6l12 12M18 6 6 18' }));
  b.append(icon);
  return b;
};

/** top of an axis with four whole steps */
export const niceMax = (v: number) => {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v / 4));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 10]) if (Number.isInteger(m * p) && m * p * 4 >= v) return m * p * 4;
  return 40 * p;
};

// ---- tooltip
export type TipRow = { color?: string; value: string; label: string };
export interface Tip {
  show: (x: number, y: number, title: string, rows: TipRow[]) => void;
  hide: () => void;
}
export function tooltip(tip: HTMLElement): Tip {
  return {
    show(x, y, title, rows) {
      tip.replaceChildren();
      tip.append(el('div', 'tip-title', title));
      for (const r of rows) {
        const row = el('div', 'tip-row');
        if (r.color) { const i = el('i'); i.style.background = r.color; row.append(i); }
        row.append(el('b', '', r.value), el('span', '', r.label));
        tip.append(row);
      }
      tip.hidden = false;
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, x + 14))}px`;
      tip.style.top = `${Math.min(innerHeight - h - 8, Math.max(8, y - h - 10))}px`;
    },
    hide() { tip.hidden = true; },
  };
}
/** the palette lives on the desk and not on the document root */
export const cssVar = (host: HTMLElement, name: string) => getComputedStyle(host).getPropertyValue(name).trim();

// ---- moving between the analytics views
const SHARED_RANGES = new Set(['7d', '30d', '90d', '12m', 'custom']);
export interface PickedRange { range: string; from: string; to: string }
/** the hash that opens another analytics view on the same dates */
export const rangeHash = (s: PickedRange, more: Record<string, string> = {}) => {
  const h = new URLSearchParams(SHARED_RANGES.has(s.range) ? { range: s.range } : {});
  if (s.range === 'custom') { h.set('from', s.from); h.set('to', s.to); }
  for (const [k, v] of Object.entries(more)) h.set(k, v);
  return h.size ? `#${h}` : '';
};
/** points the sidebar's analytics links at the same dates */
export function carryRange(s: PickedRange) {
  document.querySelectorAll<HTMLAnchorElement>('a[data-analytics-view]').forEach((a) => {
    a.href = `${a.getAttribute('href')!.split('#')[0]}${rangeHash(s)}`;
  });
}

// ---- stat tiles
export interface TileDef {
  label: string;
  value: string;
  /** relative change or an absolute one when unit is set */
  delta: number | null;
  /** whether a rise is an improvement */
  good: boolean;
  /** a rate compared in percentage points */
  pp?: boolean;
  /** formats an absolute change such as positions */
  unit?: (abs: number) => string;
  /** turns the tile into the switch for the chart */
  pressed?: boolean;
  onPick?: () => void;
}
export function tile(d: TileDef, prevLabel: string) {
  const t = d.onPick ? button('tile tile-pick', '', d.onPick) : el('div', 'tile');
  if (d.onPick) t.setAttribute('aria-pressed', String(!!d.pressed));
  t.append(el('div', 'tile-label', d.label), el('div', 'tile-value', d.value));
  const delta = el('div', 'tile-delta');
  if (d.delta === null || !Number.isFinite(d.delta)) delta.textContent = 'no earlier data';
  else {
    const size = Math.abs(d.delta);
    const amount = d.unit ? d.unit(size) : d.pp ? `${Math.round(size * 100)} pts` : `${(size * 100).toFixed(0)}%`;
    // a change too small to show has no direction
    const way = parseFloat(amount) === 0 ? 0 : Math.sign(d.delta);
    const better = d.good ? way > 0 : way < 0;
    const txt = `${way > 0 ? '+' : way < 0 ? '−' : '±'}${amount}`;
    const s = el('span', way ? (better ? 'up' : 'down') : '', txt);
    delta.append(s, document.createTextNode(` vs ${prevLabel}`));
  }
  t.append(delta);
  return t;
}

// ---- line chart with the previous period behind it
export interface LineSpec {
  /** buckets of the current period with one value each and null for a gap */
  days: Date[];
  current: (number | null)[];
  prevDays: Date[];
  /** null when there is nothing to compare with */
  previous: (number | null)[] | null;
  label: string;
  prevLabel?: string;
  /** unit after a value in the tooltip */
  name: string;
  title: string;
  empty: string;
  hourly?: boolean;
  /** formats values in the tooltip */
  format?: (v: number) => string;
  /** formats the axis */
  axis?: (v: number) => string;
  /** smaller is better and sits higher */
  invert?: boolean;
  /** index of the first bucket that is still being counted */
  openFrom?: number;
}
export function lineChart(host: HTMLElement, legend: HTMLElement, tip: Tip, s: LineSpec) {
  const { days, prevDays, hourly = false, invert = false } = s;
  const a = s.current;
  const b = s.previous;
  const format = s.format ?? ((v: number) => nf.format(v));
  const axisText = s.axis ?? ((v: number) => compact.format(v));
  const seen = (v: number | null | undefined): v is number => v !== null && v !== undefined;
  const li = (cls: string, text: string) => { const e = el('span'); e.append(el('i', cls), document.createTextNode(text)); return e; };
  legend.replaceChildren(li('', s.label));
  if (b) legend.append(li('prev', s.prevLabel ?? 'Previous period'));
  const openFrom = s.openFrom !== undefined && s.openFrom >= 0 && s.openFrom < days.length ? s.openFrom : null;
  if (openFrom !== null) legend.append(li('open', 'Still being counted'));

  host.replaceChildren();
  if (!a.some(Boolean) && !(b ?? []).some(Boolean)) { host.append(el('div', 'empty', s.empty)); return; }
  const W = host.clientWidth, H = host.clientHeight;
  if (!W || !H) return;
  const pl = 40, pr = 12, pt = 8, pb = 24;
  const iw = W - pl - pr, ih = H - pt - pb;
  const max = niceMax(Math.max(...a.filter(seen), ...(b ?? []).filter(seen)));
  const n = days.length;
  const x = (i: number) => pl + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => (invert ? pt + (v / max) * ih : pt + ih - (v / max) * ih);
  const floor = pt + ih;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${s.title} over time` });
  const grid = svgEl('g', { class: 'grid' }), axis = svgEl('g', { class: 'axis' });
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    if (invert ? k < 4 : k) grid.append(svgEl('line', { x1: pl, x2: W - pr, y1: y(v), y2: y(v) }));
    if (invert && !k) continue;
    const t = svgEl('text', { x: pl - 8, y: y(v) + 4, 'text-anchor': 'end' }); t.textContent = axisText(v); axis.append(t);
  }
  const ticks = Math.min(n, Math.max(2, Math.floor(iw / 80)));
  for (let k = 0; k < ticks; k++) {
    const i = Math.round((k / Math.max(1, ticks - 1)) * (n - 1));
    const t = svgEl('text', { x: x(i), y: H - 6, 'text-anchor': k === 0 ? 'start' : k === ticks - 1 ? 'end' : 'middle' });
    t.textContent = hourly ? days[i].toLocaleTimeString('en-US', { hour: 'numeric' }) : fmtDay(days[i]);
    axis.append(t);
  }
  svg.append(grid, svgEl('line', { class: 'baseline', x1: pl, x2: W - pr, y1: floor, y2: floor }), axis);
  const path = (vals: (number | null)[], from = 0, to = vals.length - 1) => {
    let d = '', open = false;
    for (let i = from; i <= to; i++) {
      const v = vals[i];
      if (!seen(v)) { open = false; continue; }
      d += `${open ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      open = true;
    }
    return d;
  };
  if (b) {
    svg.append(svgEl('path', { class: 'line-prev', d: path(b) }));
    if (n === 1 && b[0]) svg.append(svgEl('circle', { class: 'dot dot-prev', cx: x(0), cy: y(b[0]), r: 3 }));
  }
  if (!invert && a.every(seen)) svg.append(svgEl('path', { class: 'area', d: `${path(a)}L${x(n - 1)},${floor}L${x(0)},${floor}Z` }));
  const settled = openFrom === null ? n - 1 : openFrom - 1;
  if (settled >= 0) svg.append(svgEl('path', { class: 'line', d: path(a, 0, settled) }));
  if (openFrom !== null) svg.append(svgEl('path', { class: 'line line-open', d: path(a, Math.max(0, settled), n - 1) }));
  // a value between two gaps has no line so it always gets a dot
  a.forEach((v, i) => {
    const alone = seen(v) && !seen(a[i - 1]) && !seen(a[i + 1]);
    if (v && (n <= 31 || alone)) svg.append(svgEl('circle', { class: 'dot', cx: x(i), cy: y(v), r: 3 }));
  });

  const cross = svgEl('line', { class: 'cross', y1: pt, y2: floor, visibility: 'hidden' });
  const hot = svgEl('circle', { class: 'dot', r: 5, visibility: 'hidden' });
  const hit = svgEl('rect', { x: pl, y: pt, width: iw, height: ih, fill: 'transparent', tabindex: 0 });
  svg.append(cross, hot, hit);
  const dayText = (d: Date) => (hourly
    ? `${fmtDay(d)}, ${d.toLocaleTimeString('en-US', { hour: 'numeric' })}`
    : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }));
  const value = (v: number | null | undefined) => (seen(v) ? format(v) : 'No data');
  const at = (i: number, cx: number, cy: number) => {
    const v = a[i];
    cross.setAttribute('x1', String(x(i))); cross.setAttribute('x2', String(x(i))); cross.setAttribute('visibility', 'visible');
    hot.setAttribute('visibility', seen(v) ? 'visible' : 'hidden');
    if (seen(v)) { hot.setAttribute('cx', String(x(i))); hot.setAttribute('cy', String(y(v))); }
    tip.show(cx, cy, dayText(days[i]), [
      { color: cssVar(host, '--series'), value: value(v), label: openFrom !== null && i >= openFrom ? `${s.name} so far` : s.name },
      ...(b ? [{ color: cssVar(host, '--prev'), value: value(b[i]), label: `${s.name} on ${dayText(prevDays[i])}` }] : []),
    ]);
  };
  let focusI = n - 1;
  hit.addEventListener('pointermove', (e) => {
    const rect = svg.getBoundingClientRect();
    const px = (((e as PointerEvent).clientX - rect.left) / rect.width) * W;
    focusI = Math.max(0, Math.min(n - 1, Math.round(((px - pl) / iw) * (n - 1))));
    at(focusI, (e as PointerEvent).clientX, (e as PointerEvent).clientY);
  });
  const off = () => { tip.hide(); cross.setAttribute('visibility', 'hidden'); hot.setAttribute('visibility', 'hidden'); };
  hit.addEventListener('pointerleave', off);
  hit.addEventListener('blur', off);
  hit.addEventListener('keydown', (e) => {
    const key = (e as KeyboardEvent).key;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    e.preventDefault();
    focusI = Math.max(0, Math.min(n - 1, focusI + (key === 'ArrowRight' ? 1 : -1)));
    const rect = svg.getBoundingClientRect();
    at(focusI, rect.left + (x(focusI) / W) * rect.width, rect.top + (y(a[focusI] ?? 0) / H) * rect.height);
  });
  host.append(svg);
}

// ---- ranked lists
export interface Col<T> {
  label: string;
  value: (row: T) => string;
  /** makes the column sortable by this number */
  num?: (row: T) => number;
  /** first click sorts lowest first */
  low?: boolean;
  /** colors the cell as a gain or a loss */
  tone?: (row: T) => 'up' | 'down' | '';
  /** hidden on narrow screens */
  wide?: boolean;
}
export interface RankSpec<T> {
  /** names the list for its expanded and sorted state and the csv file */
  name: string;
  rows: T[];
  cols: Col<T>[];
  label: (row: T) => string;
  sub?: (row: T) => string;
  title?: (row: T) => string;
  href?: (row: T) => string | null;
  /** length of the bar behind the row before any sorting */
  bar: (row: T) => number;
  pick?: (row: T) => void;
  pickLabel?: (row: T) => string;
  empty: string;
  /** heading of the first column */
  head?: string;
  /** rows before the list is expanded */
  top?: number;
}
export interface ListState {
  expanded: Set<string>;
  sort: Map<string, { col: string; low: boolean }>;
}
export const listState = (): ListState => ({ expanded: new Set(), sort: new Map() });

/** the site a view was opened for when it is not the main one */
export const pageSite = () => document.getElementById('board')?.dataset.site ?? '';
/** query parameters of a call to the admin with the view's site */
export function siteParams(init: Record<string, string> = {}) {
  const p = new URLSearchParams(init);
  if (pageSite()) p.set('site', pageSite());
  return p;
}

export function saveCsv(name: string, lines: string[][]) {
  // a leading quote keeps a spreadsheet from running a cell as a formula
  const plain = (s: string) => (/^[=+@\t\r]/.test(s) || /^-(?![\d.])/.test(s) ? `'${s}` : s);
  const q = (s: string) => `"${plain(s).replace(/"/g, '""')}"`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.map((l) => l.map(q).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = `${pageSite().replace(/\./g, '-') || 'bengreenberg'}-${name}-${ymd(new Date())}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function rankList<T>(body: HTMLElement, st: ListState, s: RankSpec<T>) {
  body.replaceChildren();
  if (!s.rows.length) { body.append(el('div', 'empty', s.empty)); return; }
  const again = () => rankList(body, st, s);
  const size = s.top ?? 10;
  const sort = st.sort.get(s.name);
  const by = sort && s.cols.find((c) => c.label === sort.col);
  const rows = by?.num ? [...s.rows].sort((p, q) => (by.num!(p) - by.num!(q)) * (sort!.low ? 1 : -1)) : s.rows;
  const measure = by?.num && !by.low ? by.num : s.bar;
  const open = st.expanded.has(s.name);
  const shown = open ? rows : rows.slice(0, size);
  const most = Math.max(...rows.map(measure), 1e-9);

  const table = el('table', 'rows');
  const head = el('tr');
  head.append(el('th', '', s.head ?? ''));
  for (const c of s.cols) {
    const th = el('th', `num${c.wide ? ' wide' : ''}`);
    if (c.num) {
      const active = sort?.col === c.label;
      if (active) th.setAttribute('aria-sort', sort!.low ? 'ascending' : 'descending');
      th.append(button('sort', c.label, () => {
        st.sort.set(s.name, { col: c.label, low: active ? !sort!.low : !!c.low });
        again();
      }));
    } else th.textContent = c.label;
    head.append(th);
  }
  const thead = el('thead');
  thead.append(head);
  table.append(thead);

  const tb = el('tbody');
  for (const row of shown) {
    const tr = el('tr');
    const key = el('td', 'key');
    const bar = el('span', 'bar');
    bar.style.width = `${Math.max(0, (measure(row) / most) * 100)}%`;
    const label = s.label(row);
    const href = s.href?.(row);
    let lab: HTMLElement;
    if (href) {
      const link = el('a', 'label', label);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.addEventListener('click', (e) => e.stopPropagation());
      lab = link;
    } else lab = el('span', 'label', label);
    key.append(bar, lab);
    const sub = s.sub?.(row);
    if (sub) key.append(el('span', 'sub', sub));
    key.title = [label, s.title?.(row)].filter(Boolean).join('\n');
    tr.append(key);
    for (const c of s.cols) tr.append(el('td', `num${c.wide ? ' wide' : ''} ${c.tone?.(row) ?? ''}`.trim(), c.value(row)));
    if (s.pick) {
      tr.tabIndex = 0;
      const apply = () => s.pick!(row);
      tr.addEventListener('click', apply);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === tr) apply(); });
      tr.setAttribute('aria-label', s.pickLabel?.(row) ?? `Filter by ${label}`);
    } else tr.className = 'static';
    tb.append(tr);
  }
  table.append(tb);
  body.append(table);

  const foot = el('div', 'list-foot');
  if (rows.length > size) {
    foot.append(button('', open ? `Show top ${size}` : `Show all ${rows.length}`, () => {
      if (open) st.expanded.delete(s.name); else st.expanded.add(s.name);
      again();
    }));
  } else foot.append(el('span'));
  foot.append(button('', 'Download CSV', () => saveCsv(s.name, [
    ['Item', ...(s.sub ? ['Detail'] : []), ...s.cols.map((c) => c.label)],
    ...rows.map((row) => [s.label(row).trim(), ...(s.sub ? [s.sub(row)] : []), ...s.cols.map((c) => c.value(row))]),
  ])));
  body.append(foot);
}
