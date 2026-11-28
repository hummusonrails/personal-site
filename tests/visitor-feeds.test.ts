import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { setImmediate } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

// Exercise the compiled real Astro application. Build this baseline before running.
// No module mocks: only outbound fetch and the native deadline factory are replaced.
// AbortSignal.timeout uses native internal timers, not Vitest's clock; this explicit
// test-only adapter records the real requested duration and uses the controlled clock.
let app: { fetch: (request: Request) => Promise<Response> };
beforeAll(async () => {
  app = (await import(/* @vite-ignore */ pathToFileURL(process.cwd() + '/.vercel/output/functions/_render.func/dist/server/entry.mjs').href)).default;
});
afterEach(() => { vi.clearAllTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const yt = 'https://www.youtube.com/feeds/videos.xml?channel_id=UC3Ug3f0ZZEBl8RQoFI6YNNQ';
const sub = 'https://codeplusconduct.substack.com/feed';
const channel = 'https://www.youtube.com/@HummusOnRails';
const subscribe = 'https://codeplusconduct.substack.com/subscribe';
const xml = '<feed>' + [1,2,3].map(i => `<entry><yt:videoId>fixture${i}</yt:videoId><title>Fixture video ${i}</title><published>2026-11-28T00:00:00Z</published></entry>`).join('') + '</feed>';
const rss = '<rss><channel><item><title>Fixture essay</title><link>https://example.com/essay</link><pubDate>Sat, 28 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>';
type Mode = 'ok' | 'timeout' | '500' | 'abort' | 'oembed-timeout' | 'shorts-timeout';
const cases: [Mode,Mode][] = [['ok','ok'],['timeout','ok'],['ok','timeout'],['timeout','timeout'],['500','ok'],['ok','500'],['abort','ok'],['ok','abort'],['oembed-timeout','ok'],['shorts-timeout','ok']];
for (const [ym,sm] of cases) test(`real SSR response: YouTube=${ym}, newsletter=${sm}`, async () => {
  vi.useFakeTimers({ toFake: ['setTimeout','clearTimeout'] });
  const deadlines: number[] = [];
  vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
    deadlines.push(ms); const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('fixture deadline','TimeoutError')), ms);
    return controller.signal;
  });
  const events: string[] = []; const unexpected: string[] = [];
  vi.stubGlobal('fetch', async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = input instanceof Request ? input.url : String(input);
    const kind = url === yt ? 'youtube' : url === sub ? 'newsletter' : /^https:\/\/www.youtube.com\/oembed\?/.test(url) ? 'oembed' : /^https:\/\/www.youtube.com\/shorts\/fixture[123]$/.test(url) ? 'shorts' : 'unknown';
    if (kind === 'unknown') { unexpected.push(url); throw new Error('unexpected outbound '+url); }
    events.push(kind+':start');
    const mode = (ym === 'oembed-timeout' && kind === 'oembed') || (ym === 'shorts-timeout' && kind === 'shorts') ? 'timeout' : kind === 'youtube' ? (ym.endsWith('-timeout') ? 'ok' : ym) : kind === 'newsletter' ? sm : 'ok';
    if (mode === 'timeout') await new Promise((_,reject) => {
      expect(init.signal).toBeTruthy();
      init.signal!.addEventListener('abort', () => {events.push(kind+':timeout');reject(init.signal!.reason)}, {once:true});
    });
    if (mode === 'abort') { events.push(kind+':abort'); throw new DOMException('fixture abort','AbortError'); }
    events.push(kind+':resolved');
    return new Response(kind === 'youtube' ? xml : kind === 'newsletter' ? rss : '{}', { status: mode === '500' ? 500 : kind === 'shorts' ? 303 : 200 });
  });
  let settled = false;
  const result = app.fetch(new Request('http://localhost/')).then(async response => {
    const body = await response.text(); settled = true; return {response,body};
  });
  const until = performance.now()+3000;
  while (!events.includes('newsletter:start') && performance.now()<until) await setImmediate();
  await vi.advanceTimersByTimeAsync(0);
  if (ym.endsWith('-timeout')) {
    const phase = ym.split('-')[0];
    const untilPhase = performance.now()+3000;
    while (!events.includes(phase+':start') && performance.now()<untilPhase) await setImmediate();
    expect(events).toContain(phase+':start');
  }
  expect(events).toContain('youtube:start'); expect(events).toContain('newsletter:start');
  if (ym === 'timeout' || sm === 'timeout' || ym.endsWith('-timeout')) {
    const fast = ym === 'timeout' ? 'newsletter' : 'youtube';
    if (!(ym === 'timeout' && sm === 'timeout')) expect(events).toContain(fast+':resolved');
    expect(settled).toBe(false);
    const deadline = ym.endsWith('-timeout') ? 8000 : 10000;
    await vi.advanceTimersByTimeAsync(deadline-1); expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
  }
  const {response,body} = await result;
  if (ym === 'timeout' && sm === 'ok') expect(events.indexOf('newsletter:resolved')).toBeLessThan(events.indexOf('youtube:timeout'));
  if (sm === 'timeout' && ym === 'ok') expect(events.indexOf('youtube:resolved')).toBeLessThan(events.indexOf('newsletter:timeout'));
  expect(deadlines.every(ms => ms === 10000 || ms === 8000)).toBe(true);
  expect(response.status).toBe(200); expect(unexpected).toEqual([]);
  expect(deadlines.filter(ms=>ms===10000)).toHaveLength(2);
  if (ym === 'ok' || ym.endsWith('-timeout')) { expect(deadlines.filter(ms=>ms===8000)).toHaveLength(6); expect(events.filter(e=>e==='oembed:start')).toHaveLength(3); expect(events.filter(e=>e==='shorts:start')).toHaveLength(3); }
  expect(body.includes('Fixture video 1')).toBe(ym==='ok' || ym.endsWith('-timeout'));
  expect(body.includes('Fixture essay')).toBe(sm==='ok');
  for (const href of [channel,subscribe]) expect(body).toContain(`href="${href}"`);
  for (const href of ['/blog','/talks','/projects','/book','/about']) expect(body).toContain(`href="${href}"`);
  // Destination navigation is exercised by the browser suite, not fabricated here.
});
