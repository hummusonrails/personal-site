// draws the google analytics report
import type { AnalyticsReport, DayPoint, EventNumbers, PageNumbers, Row, SessionNumbers, Totals } from '../../lib/google/analytics-report';
import {
  compactOr, country, dur, el, flag, lineChart, nf, pageSite, pct, rangeHash, rankList, share, signed, tile, ymd, type Col, type TileDef,
} from './desk-kit';
import { fill, googleView, rangeText, tabs, type View } from './google-view';

const NOT_SET = '(not set)';
const OTHER = '(other)';
const NONE = 'n/a';
const plain = (v: string) => (v === NOT_SET ? 'Not set' : v === OTHER ? 'Other' : v.replaceAll(NOT_SET, 'not set'));
const place = (id: string) => (flag(id) ? `${flag(id)}  ${country(id)}` : plain(id));
const device = (v: string) => (v === 'smart tv' ? 'Smart TV' : plain(v).replace(/^./, (c) => c.toUpperCase()));
const time = (seconds: number | null) => (seconds === null ? NONE : dur(seconds * 1000));
const rate = (v: number | null) => (v === null ? NONE : share(v));
/** relative change in the whole percents shown or null without anything to compare with */
const relative = (now: number, before: number) => {
  const by = pct(now, before);
  if (by === null) return now ? null : 0;
  return Math.round(by * 100) / 100;
};

// ---- tiles and the chart they switch
interface Metric {
  label: string;
  value: (t: Totals) => string;
  delta: (now: Totals, before: Totals) => number | null;
  unit?: TileDef['unit'];
}
interface ChartMetric extends Metric {
  /** what the tooltip counts */
  name: string;
  point: (p: DayPoint) => number | null;
  /** value of a day without events */
  missing: number | null;
  format?: (v: number) => string;
  axis?: (v: number) => string;
  empty: string;
}
type Count = 'users' | 'newUsers' | 'sessions' | 'views' | 'events' | 'keyEvents';
const count = (label: string, key: Count): Metric => ({
  label, value: (t) => compactOr(t[key]), delta: (now, before) => relative(now[key], before[key]),
});
const daily = (label: string, key: 'users' | 'sessions' | 'views'): ChartMetric => ({
  ...count(label, key), name: key, point: (p) => p[key], missing: 0, empty: `No ${key} in this range.`,
});
const CHARTED: Record<string, ChartMetric> = {
  users: daily('Users', 'users'),
  sessions: daily('Sessions', 'sessions'),
  views: daily('Views', 'views'),
  rate: {
    label: 'Engagement rate',
    name: 'engagement rate',
    value: (t) => rate(t.engagementRate),
    // rounded to what the tile shows so an arrow never stands beside a zero
    delta: (now, before) => (now.engagementRate === null || before.engagementRate === null
      ? null : Math.round((now.engagementRate - before.engagementRate) * 1000) / 1000),
    unit: (points) => `${(points * 100).toFixed(1)} pts`,
    point: (p) => (p.engagementRate === null ? null : p.engagementRate * 100),
    missing: null,
    format: (v) => `${v.toFixed(1)}%`,
    axis: (v) => `${v}%`,
    empty: 'No engaged sessions in this range.',
  },
};
const MORE: Metric[] = [
  count('New users', 'newUsers'),
  {
    label: 'Engagement time per session',
    value: (t) => time(t.engagementTime),
    delta: (now, before) => (now.engagementTime === null || before.engagementTime === null
      ? null : relative(now.engagementTime, before.engagementTime)),
  },
  count('Events', 'events'),
  count('Key events', 'keyEvents'),
];

// ---- columns
const num = <T>(label: string, of: (n: T) => number, more: Partial<Col<Row<T>>> = {}): Col<Row<T>> => ({
  label, value: (r) => nf.format(of(r.current)), num: (r) => of(r.current), ...more,
});
const engaged: Col<Row<SessionNumbers>> = {
  label: 'Engaged', value: (r) => rate(r.current.engagementRate), num: (r) => r.current.engagementRate ?? -1,
};
/** relative change of the list's main number with new rows sorted above every rise */
function change<T>(of: (n: T) => number): Col<Row<T>> {
  const by = (r: Row<T>) => (r.previous ? relative(of(r.current), of(r.previous)) : null);
  return {
    label: 'Change',
    value: (r) => signed(by(r)) || 'new',
    num: (r) => by(r) ?? Number.MAX_SAFE_INTEGER,
    low: true,
    tone: (r) => { const c = by(r); return !c ? '' : c > 0 ? 'up' : 'down'; },
    wide: true,
  };
}

interface ListDef<T> {
  rows: Row<T>[];
  main: (n: T) => number;
  /** what the main number counts */
  unit: string;
  cols: Col<Row<T>>[];
  label?: (key: string) => string;
  /** the filter a row sets */
  filter?: string;
  title?: (row: Row<T>) => string;
  sub?: (row: Row<T>) => string;
  head: string;
  empty: string;
}

export function start(board: HTMLElement) {
  const $ = (id: string) => document.getElementById(id)!;
  const chosen = new Map<string, string>();

  function list<T>(body: HTMLElement, name: string, view: View, compared: boolean, d: ListDef<T>) {
    const label = d.label ?? plain;
    rankList(body, view.lists, {
      name,
      rows: d.rows,
      cols: compared ? [...d.cols, change(d.main)] : d.cols,
      label: (r) => label(r.key),
      sub: d.sub,
      title: (r) => [d.title?.(r), r.previous && `${nf.format(d.main(r.previous))} ${d.unit} in the previous period`].filter(Boolean).join('\n'),
      bar: (r) => d.main(r.current),
      // google has no filter for the folded row
      pick: d.filter ? (r) => { if (r.key !== OTHER) view.filter({ [d.filter!]: r.key }); } : undefined,
      head: d.head,
      empty: d.empty,
    });
  }

  function drawTiles({ summary: { current, previous } }: AnalyticsReport, view: View, picked: string) {
    const make = (m: Metric, pick: Partial<TileDef> = {}) => tile({
      label: m.label,
      value: m.value(current!),
      delta: previous && m.delta(current!, previous),
      good: true,
      unit: m.unit,
      ...pick,
    }, view.prevLabel);
    $('tiles').replaceChildren(...Object.entries(CHARTED).map(([key, m]) => make(m, {
      pressed: key === picked,
      onPick: () => {
        view.setOption('metric', key);
        // the tiles were drawn again so the focus moves to the new one
        $('tiles').querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
      },
    })));
    $('more-tiles').replaceChildren(...MORE.map((m) => make(m)));
  }

  function drawTrend(r: AnalyticsReport, view: View, m: ChartMetric) {
    const now = fill(r.range.from, r.range.to, r.series.current, m.point, m.missing);
    const before = fill(r.range.prevFrom, r.range.prevTo, r.series.previous, m.point, m.missing);
    const open = now.days.findIndex((d) => ymd(d) === r.openFrom);
    $('trend-title').textContent = m.label;
    lineChart($('trend'), $('trend-legend'), view.tip, {
      days: now.days,
      current: now.values,
      prevDays: before.days,
      previous: r.summary.previous && before.values,
      label: rangeText(r.range.from, r.range.to),
      name: m.name,
      title: m.label,
      empty: m.empty,
      format: m.format,
      axis: m.axis,
      openFrom: open < 0 ? undefined : open,
    });
  }

  function drawLists(r: AnalyticsReport, view: View) {
    const { current, previous } = r.summary;
    const compared = !!previous;
    const keyed = !!(current?.keyEvents || previous?.keyEvents);
    board.classList.toggle('keyed', keyed);
    const visits: Col<Row<SessionNumbers>>[] = [
      num('Sessions', (n) => n.sessions),
      num('Users', (n) => n.users, { wide: true }),
      engaged,
      ...(keyed ? [num<SessionNumbers>('Key events', (n) => n.keyEvents, { wide: true })] : []),
    ];
    const sessions = (rows: Row<SessionNumbers>[], filter: string, head: string, label?: (key: string) => string): ListDef<SessionNumbers> => ({
      rows, filter, head, label, main: (n) => n.sessions, unit: 'sessions', cols: visits, empty: 'No sessions in this range.',
    });

    const titles = new Map(r.pages.map((p) => [p.key, p.title]));
    list<PageNumbers>($('pages'), 'google-pages', view, compared, {
      rows: r.pages,
      main: (n) => n.views,
      unit: 'views',
      cols: [
        num('Views', (n) => n.views),
        num('Users', (n) => n.users),
        { label: 'Avg time', value: (x) => time(x.current.engagementTime), num: (x) => x.current.engagementTime ?? -1, wide: true },
      ],
      filter: 'page',
      title: (x) => titles.get(x.key) ?? '',
      head: 'Page',
      empty: 'No page views in this range.',
    });
    list($('landings'), 'google-landing-pages', view, compared, sessions(r.landings, 'landing', 'Landing page'));
    list($('countries'), 'google-countries', view, compared, sessions(r.countries, 'country', 'Country', place));
    tabs(board.querySelector('[data-panel="traffic"]')!, chosen, (tab, body) => (tab === 'channels'
      ? list(body, 'google-channels', view, compared, sessions(r.channels, 'channel', 'Channel'))
      : list(body, 'google-sources', view, compared, sessions(r.sources, 'source', 'Source / medium'))));
    tabs(board.querySelector('[data-panel="tech"]')!, chosen, (tab, body) => (tab === 'devices'
      ? list(body, 'google-devices', view, compared, sessions(r.devices, 'device', 'Device', device))
      : list(body, 'google-hostnames', view, compared, sessions(r.hosts, 'host', 'Hostname'))));

    $('key-events').textContent = current?.keyEvents ? '' : 'No key events in this range';
    list<EventNumbers>($('events'), 'google-events', view, compared, {
      rows: r.events,
      main: (n) => n.count,
      unit: 'events',
      cols: [
        num('Count', (n) => n.count),
        num('Users', (n) => n.users, { wide: true }),
        num('Key events', (n) => n.keyEvents),
      ],
      sub: (x) => (x.current.keyEvents || x.previous?.keyEvents ? 'Key event' : ''),
      head: 'Event',
      empty: 'No events in this range.',
    });
  }

  googleView<AnalyticsReport>({
    board,
    source: 'Google Analytics',
    endpoint: '/api/admin/google-analytics',
    filters: {
      page: { label: 'Page', show: plain },
      landing: { label: 'Landing page', show: plain },
      channel: { label: 'Channel', show: plain },
      source: { label: 'Source / medium', show: plain },
      country: { label: 'Country', show: place },
      device: { label: 'Device', show: device },
      host: { label: 'Hostname', show: plain },
    },
    options: { metric: 'users' },
    empty: (r, view) => (r.summary.current ? null : {
      title: 'No data in this range',
      text: Object.keys(view.filters).length
        ? 'Google Analytics counted nothing that matches these filters.'
        : 'Google Analytics counted nothing on these days.',
    }),
    chipLinks(view) {
      const { page } = view.filters;
      // rows such as (not set) are no page and the pages view covers the main site
      if (!page?.startsWith('/') || pageSite()) return [];
      const link = el('a', '', 'Open in Pages');
      link.href = `/admin/analytics/pages${rangeHash(view.range, { path: page })}`;
      return [link];
    },
    draw(r, view) {
      const asked = view.option('metric');
      const picked = Object.hasOwn(CHARTED, asked) ? asked : 'users';
      drawTiles(r, view, picked);
      drawTrend(r, view, CHARTED[picked]);
      drawLists(r, view);
      const gaps = [
        r.folded && 'Google folded rare values into one row named Other.',
        r.withheld && 'Google withheld rows that could identify someone.',
      ].filter(Boolean);
      $('gaps').hidden = !gaps.length;
      $('gaps').textContent = gaps.join(' ');
      $('foot').textContent = `Days follow the property's time zone (${r.timeZone}), and Google can take a day or two to finish counting them.`;
    },
  });
}
