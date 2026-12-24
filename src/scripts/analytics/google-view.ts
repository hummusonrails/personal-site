// dates and filters and loading and failure states for the views that read from google
import {
  addDays, button, carryRange, day0, el, fmtDay, listState, parseYmd, siteParams, tooltip, ymd, type ListState, type Tip,
} from './desk-kit';

export interface GoogleRange { from: string; to: string; prevFrom: string; prevTo: string; days: number }
export interface GoogleReport { range: GoogleRange }
export interface FilterDef { label: string; show?: (value: string) => string }
export interface Message { title: string; text: string }

/** the body of a failed answer from the google admin routes */
export interface Failure { error: string; code?: 'unconfigured' | 'google' | 'failed'; missing?: string[] }

export function failureMessage(f: Failure, source: string): Message {
  if (f.code === 'unconfigured') {
    return {
      title: `${source} is not connected`,
      text: f.missing?.length && f.error.startsWith('Missing') ? `Set ${f.missing.join(' and ')} to connect it.` : `${f.error}.`,
    };
  }
  if (f.code === 'google') return { title: 'Google returned an error', text: f.error };
  return { title: 'Could not load the numbers', text: f.error };
}

/** a json call that throws the failure the route answered with */
export class RouteError extends Error {
  constructor(readonly failure: Failure) { super(failure.error); }
}
export async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init });
  } catch {
    throw new RouteError({ error: 'The site did not answer.' });
  }
  if (res.status === 401) { location.href = '/admin/login'; throw new RouteError({ error: 'Signed out' }); }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new RouteError(body?.error ? body : { error: `The site answered ${res.status}.` });
  return body as T;
}
export const failureOf = (err: unknown): Failure =>
  err instanceof RouteError ? err.failure : { error: err instanceof Error ? err.message : String(err) };

/** a block that says why a card has nothing to show */
export function messageBox(m: Message, retry?: () => void) {
  const box = el('div', 'message');
  box.append(el('strong', '', m.title), el('span', '', m.text));
  if (retry) box.append(button('action', 'Try again', retry));
  return box;
}

export const daysOf = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = parseYmd(from); ymd(d) <= to; d = addDays(d, 1)) out.push(ymd(d));
  return out;
};
/** one value per day of the period with the days google left out filled in */
export function fill<P extends { day: string }>(from: string, to: string, points: P[], pick: (p: P) => number | null, missing: number | null = 0) {
  const byDay = new Map(points.map((p) => [p.day, p]));
  const days = daysOf(from, to);
  return { days: days.map(parseYmd), values: days.map((d) => (byDay.has(d) ? pick(byDay.get(d)!) : missing)) };
}

export const rangeText = (from: string, to: string) => {
  const a = parseYmd(from), b = parseYmd(to);
  if (from === to) return fmtDay(b, true);
  return `${fmtDay(a, a.getFullYear() !== b.getFullYear())} to ${fmtDay(b, true)}`;
};

export interface ViewOptions<R extends GoogleReport> {
  board: HTMLElement;
  /** name used in messages such as Search Console */
  source: string;
  endpoint: string;
  /** query parameters the route accepts as filters */
  filters: Record<string, FilterDef>;
  /** settings that only change how the report is drawn with their defaults */
  options?: Record<string, string>;
  draw: (report: R, view: View) => void;
  /** a message to show in place of the report */
  empty?: (report: R, view: View) => Message | null;
  /** adds links beside the filter chips */
  chipLinks?: (view: View) => HTMLElement[];
}
export interface View {
  readonly filters: Readonly<Record<string, string>>;
  readonly range: { range: string; from: string; to: string };
  readonly tip: Tip;
  readonly lists: ListState;
  readonly prevLabel: string;
  /** adds filters and loads the report again */
  filter: (add: Record<string, string>) => void;
  /** removes filters and loads the report again */
  unfilter: (...keys: string[]) => void;
  option: (key: string) => string;
  /** changes a setting and draws again without loading */
  setOption: (key: string, value: string) => void;
  /** the parameters of the current range and filters */
  params: () => URLSearchParams;
  reload: () => void;
}

/** runs one view with its state in the url hash and [data-report] shown only with a report */
export function googleView<R extends GoogleReport>(o: ViewOptions<R>): View {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const { board } = o;
  const RANGES = [...document.querySelectorAll<HTMLButtonElement>('[data-range]')];
  const keys = new Set(RANGES.map((b) => b.dataset.range!));
  const range = { range: '30d', from: '', to: '' };
  let filters: Record<string, string> = {};
  let options: Record<string, string> = { ...o.options };
  let report: R | null = null;
  let seq = 0;

  const readHash = () => {
    const h = new URLSearchParams(location.hash.slice(1));
    const key = h.get('range') || '30d';
    range.from = h.get('from') || '';
    range.to = h.get('to') || '';
    range.range = keys.has(key) && (key !== 'custom' || (range.from && range.to)) ? key : '30d';
    filters = {};
    for (const k of Object.keys(o.filters)) { const v = h.get(`f.${k}`); if (v) filters[k] = v; }
    options = { ...o.options };
    for (const k of Object.keys(options)) { const v = h.get(k); if (v) options[k] = v; }
  };
  const writeHash = () => {
    const h = new URLSearchParams({ range: range.range });
    if (range.range === 'custom') { h.set('from', range.from); h.set('to', range.to); }
    for (const [k, v] of Object.entries(options)) if (v !== o.options![k]) h.set(k, v);
    for (const [k, v] of Object.entries(filters)) h.set(`f.${k}`, v);
    if (`#${h}` !== location.hash) history.replaceState(null, '', `#${h}`);
    carryRange(range);
  };

  const view: View = {
    get filters() { return filters; },
    get range() { return range; },
    tip: tooltip($('tip')),
    lists: listState(),
    prevLabel: 'the previous period',
    filter(add) { Object.assign(filters, add); load(); },
    unfilter(...drop) { for (const k of drop) delete filters[k]; load(); },
    option: (key) => options[key],
    setOption(key, value) { options[key] = value; writeHash(); redraw(); },
    params() {
      const p = siteParams({ range: range.range });
      if (range.range === 'custom') { p.set('from', range.from); p.set('to', range.to); }
      for (const [k, v] of Object.entries(filters)) p.set(k, v);
      return p;
    },
    reload: () => load(),
  };

  function controls() {
    RANGES.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.range === range.range)));
    $('custom').hidden = range.range !== 'custom';
    if (range.range === 'custom') { $<HTMLInputElement>('from').value = range.from; $<HTMLInputElement>('to').value = range.to; }
    const chips = Object.entries(filters).map(([k, v]) => {
      const chip = el('span', 'chip', `${o.filters[k].label}: `);
      const text = o.filters[k].show?.(v) ?? v;
      const value = el('b', '', text);
      value.title = text;
      const x = button('', '×', () => view.unfilter(k));
      x.setAttribute('aria-label', `Remove filter ${o.filters[k].label}`);
      chip.append(value, x);
      return chip;
    });
    $('chips').replaceChildren(...chips, ...(o.chipLinks?.(view) ?? []));
  }

  function show(message: Message | null, retry = false) {
    const state = $('state');
    state.hidden = !message;
    if (message) state.replaceChildren(messageBox(message, retry ? () => load() : undefined));
    board.querySelectorAll<HTMLElement>('[data-report]').forEach((e) => { e.hidden = !!message; });
  }

  function redraw() {
    if (!report) return;
    const message = o.empty?.(report, view) ?? null;
    show(message);
    if (!message) o.draw(report, view);
  }

  async function load() {
    writeHash();
    controls();
    view.tip.hide();
    const mine = ++seq;
    board.setAttribute('aria-busy', 'true');
    try {
      const r = await call<R>(`${o.endpoint}?${view.params()}`);
      if (mine !== seq) return;
      report = r;
      $('range-label').textContent = `${rangeText(r.range.from, r.range.to)}, compared with ${rangeText(r.range.prevFrom, r.range.prevTo)}`;
      redraw();
    } catch (err) {
      if (mine !== seq) return;
      report = null;
      $('range-label').textContent = '';
      const f = failureOf(err);
      show(failureMessage(f, o.source), f.code !== 'unconfigured');
    } finally {
      if (mine === seq) board.setAttribute('aria-busy', 'false');
    }
  }

  RANGES.forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.range !== 'custom') { range.range = b.dataset.range!; load(); return; }
    const from = $<HTMLInputElement>('from'), to = $<HTMLInputElement>('to');
    const now = day0(new Date());
    if (!from.value) from.value = report?.range.from ?? ymd(addDays(now, -30));
    if (!to.value) to.value = report?.range.to ?? ymd(addDays(now, -1));
    from.max = to.max = ymd(now);
    RANGES.forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    $('custom').hidden = false;
  }));
  $('apply').addEventListener('click', () => {
    const f = $<HTMLInputElement>('from').value, t = $<HTMLInputElement>('to').value;
    if (!f || !t) return;
    Object.assign(range, { range: 'custom', from: f <= t ? f : t, to: f <= t ? t : f });
    load();
  });
  let timer = 0;
  addEventListener('resize', () => { clearTimeout(timer); timer = window.setTimeout(redraw, 150); });
  addEventListener('hashchange', () => { readHash(); load(); });

  readHash();
  // the caller holds the view before the first report is drawn
  queueMicrotask(load);
  return view;
}

/** wires a [data-panel] card's tabs to a drawing function and draws the first one */
export function tabs(panel: HTMLElement, chosen: Map<string, string>, draw: (tab: string, body: HTMLElement) => void) {
  const all = [...panel.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const name = panel.dataset.panel!;
  const current = chosen.get(name) ?? all[0].dataset.tab!;
  for (const t of all) {
    t.setAttribute('aria-selected', String(t.dataset.tab === current));
    t.onclick = () => { chosen.set(name, t.dataset.tab!); tabs(panel, chosen, draw); };
  }
  draw(current, panel.querySelector<HTMLElement>('[data-body]')!);
}
