import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { setImmediate } from 'node:timers/promises';
import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import { featuredVideos, featuredShorts } from '@/data/youtube';

// Exercise the compiled real Astro application. Build this checkout before running.
// No module mocks: only outbound fetch and the native deadline factory are replaced.
// AbortSignal.timeout uses native internal timers, not Vitest's clock; this explicit
// test-only adapter records the real requested duration and uses the controlled clock.
let app: { fetch: (request: Request) => Promise<Response> };
beforeAll(async () => {
  const entry = process.cwd() + '/.vercel/output/functions/_render.func/dist/server/entry.mjs';
  const latest = (path:string):number => statSync(path).isDirectory() ? Math.max(...readdirSync(path).map(n=>latest(resolve(path,n)))) : statSync(path).mtimeMs;
  expect(statSync(entry).mtimeMs, 'Run npm run build in this checkout before feed tests').toBeGreaterThanOrEqual(Math.max(latest('src'),latest('astro.config.mjs')));
  app = (await import(/* @vite-ignore */ pathToFileURL(process.cwd() + '/.vercel/output/functions/_render.func/dist/server/entry.mjs').href)).default;
});
let activeResult: Promise<unknown> | undefined;
let controllers: AbortController[] = [];
afterEach(async () => {
  for (const c of controllers) c.abort(new DOMException('test cleanup','AbortError'));
  await vi.runAllTimersAsync();
  await activeResult?.catch(() => {});
  activeResult = undefined; controllers = [];
  vi.clearAllTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
});
const yt = 'https://www.youtube.com/feeds/videos.xml?channel_id=UC3Ug3f0ZZEBl8RQoFI6YNNQ';
const sub = 'https://codeplusconduct.substack.com/feed';
const channel = 'https://www.youtube.com/@HummusOnRails';
const subscribe = 'https://codeplusconduct.substack.com/subscribe';
function checkFeatured(html: string) {
  const { document } = parseHTML(html);
  for (const [selector, records, base] of [
    ['.yt-card', featuredVideos, 'https://www.youtube.com/watch?v='],
    ['.yt-short', featuredShorts, 'https://www.youtube.com/shorts/'],
  ] as const) {
    const cards = document.querySelectorAll(selector);
    expect(cards).toHaveLength(records.length);
    for (const [i, { id, title }] of records.entries()) {
      const src = `/static/images/youtube/${id}.jpg`;
      expect(cards[i].getAttribute('href')).toBe(base + id);
      expect(cards[i].textContent).toContain(title);
      expect(cards[i].querySelector('img')?.getAttribute('src')).toBe(src);
      expect(statSync('.vercel/output/static' + src).size).toBeGreaterThan(0);
    }
  }
}
const xml = '<feed>' + [1,2,3].map(i => `<entry><yt:videoId>fixture${i}</yt:videoId><title>Fixture video ${i}</title><published>2026-11-28T00:00:00Z</published></entry>`).join('') + '</feed>';
const rss = '<rss><channel><item><title>Fixture essay</title><link>https://example.com/essay</link><pubDate>Sat, 28 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>';
type Mode = 'ok' | 'timeout' | '500' | 'abort' | 'oembed-timeout' | 'shorts-timeout';
const cases: [Mode,Mode][] = [['ok','ok'],['timeout','ok'],['ok','timeout'],['timeout','timeout'],['500','ok'],['ok','500'],['abort','ok'],['ok','abort'],['oembed-timeout','ok'],['shorts-timeout','ok']];
for (const [ym,sm] of cases) test(`real SSR response: YouTube=${ym}, newsletter=${sm}`, async () => {
  vi.useFakeTimers({ toFake: ['setTimeout','clearTimeout'] });
  const deadlines: number[] = [];
  const duration = new WeakMap<AbortSignal,number>();
  const stalled: {kind:string;id:string;reason:string}[] = [];
  const started: {kind:string;id:string;signal:AbortSignal | null | undefined;ms:number | undefined}[] = [];
  vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
    deadlines.push(ms); const controller = new AbortController(); controllers.push(controller); duration.set(controller.signal, ms);
    setTimeout(() => controller.abort(new DOMException('fixture deadline','TimeoutError')), ms);
    return controller.signal;
  });
  const events: string[] = []; const unexpected: string[] = [];
  vi.stubGlobal('fetch', async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = input instanceof Request ? input.url : String(input);
    const kind = url === yt ? 'youtube' : url === sub ? 'newsletter' : /^https:\/\/www.youtube.com\/oembed\?/.test(url) ? 'oembed' : /^https:\/\/www.youtube.com\/shorts\/fixture[123]$/.test(url) ? 'shorts' : 'unknown';
    if (kind === 'unknown') { unexpected.push(url); throw new Error('unexpected outbound '+url); }
    events.push(kind+':start');
    const parsed = new URL(url);
    const id = kind === 'oembed' ? new URL(parsed.searchParams.get('url')!).searchParams.get('v')! : kind === 'shorts' ? parsed.pathname.split('/').pop()! : kind;
    started.push({kind,id,signal:init.signal,ms:duration.get(init.signal!)});
    const mode = (ym === 'oembed-timeout' && kind === 'oembed') || (ym === 'shorts-timeout' && kind === 'shorts') ? 'timeout' : kind === 'youtube' ? (ym.endsWith('-timeout') ? 'ok' : ym) : kind === 'newsletter' ? sm : 'ok';
    if (mode === 'timeout') await new Promise((_,reject) => {
      expect(init.signal).toBeTruthy();
      const abort = () => { events.push(kind+':timeout'); stalled.push({kind,id,reason:init.signal!.reason.name}); reject(init.signal!.reason); };
      if (init.signal!.aborted) abort(); else init.signal!.addEventListener('abort', abort, {once:true});
    });
    if (mode === 'abort') { events.push(kind+':abort'); throw new DOMException('fixture abort','AbortError'); }
    events.push(kind+':resolved');
    return new Response(kind === 'youtube' ? xml : kind === 'newsletter' ? rss : '{}', { status: mode === '500' ? 500 : kind === 'shorts' ? 303 : 200 });
  });
  // The homepage shell renders without waiting on either feed; each feed renders in its own server island.
  const shell = await app.fetch(new Request('http://localhost/'));
  const shellBody = await shell.text();
  expect(shell.status).toBe(200); expect(events).toEqual([]);
  checkFeatured(shellBody);
  const islands = ['SubstackFeed','YouTubeFeed'].map(name => [...shellBody.matchAll(/\/_server-islands\/[^"'\s<]+/g)].map(m => m[0].replaceAll('&amp;','&')).find(p => p.startsWith(`/_server-islands/${name}?`)));
  expect(islands.every(Boolean), 'both island paths in the shell').toBe(true);
  let settled = false;
  const done = {SubstackFeed: false, YouTubeFeed: false};
  const result = Promise.all(islands.map(async (path, i) => {
    const response = await app.fetch(new Request('http://localhost'+path)); const body = await response.text();
    done[i === 0 ? 'SubstackFeed' : 'YouTubeFeed'] = true;
    return {response, body};
  })).then(([newsletter, youtube]) => {
    settled = true;
    return {newsletter, youtube, body: shellBody + newsletter.body + youtube.body};
  });
  activeResult = result;
  const until = performance.now()+3000;
  while (!['newsletter:start','youtube:start'].every(e => events.includes(e)) && performance.now()<until) await setImmediate();
  await vi.advanceTimersByTimeAsync(0);
  if (ym.endsWith('-timeout')) {
    const phase = ym.split('-')[0];
    const untilPhase = performance.now()+3000;
    while (!events.includes(phase+':start') && performance.now()<untilPhase) await setImmediate();
    expect(events).toContain(phase+':start');
    expect(started.filter(r => r.kind===phase).map(r=>r.id).sort()).toEqual(['fixture1','fixture2','fixture3']);
  }
  expect(events).toContain('youtube:start'); expect(events).toContain('newsletter:start');
  if (ym === 'timeout' || sm === 'timeout' || ym.endsWith('-timeout')) {
    const fast = ym === 'timeout' || ym.endsWith('-timeout') ? 'newsletter' : 'youtube';
    if (!(ym === 'timeout' && sm === 'timeout')) {
      expect(events).toContain(fast+':resolved');
      if (ym.endsWith('-timeout')) expect(events).toContain('youtube:resolved');
      // The healthy island's rendered response completes while its peer is still held before the deadline.
      const healthy = fast === 'newsletter' ? 'SubstackFeed' : 'YouTubeFeed';
      const held = healthy === 'SubstackFeed' ? 'YouTubeFeed' : 'SubstackFeed';
      const untilHealthy = performance.now()+3000;
      while (!done[healthy] && performance.now()<untilHealthy) { await vi.advanceTimersByTimeAsync(0); await setImmediate(); }
      expect(done[healthy], `${healthy} response completes while ${held} is held`).toBe(true);
      expect(done[held], `${held} still held`).toBe(false);
    } else expect(done).toEqual({SubstackFeed: false, YouTubeFeed: false});
    expect(settled).toBe(false);
    const deadline = ym.endsWith('-timeout') ? 8000 : 10000;
    await vi.advanceTimersByTimeAsync(deadline-1); expect(settled).toBe(false); expect(stalled).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    const expected = ym.endsWith('-timeout') ? [1,2,3].map(i=>({kind:ym.split('-')[0],id:'fixture'+i,reason:'TimeoutError'})) : [...(ym==='timeout' ? [{kind:'youtube',id:'youtube',reason:'TimeoutError'}] : []), ...(sm==='timeout' ? [{kind:'newsletter',id:'newsletter',reason:'TimeoutError'}] : [])];
    expect(stalled).toEqual(expect.arrayContaining(expected)); expect(stalled).toHaveLength(expected.length);
  }
  const {newsletter,youtube,body} = await result;
  // Assertions live outside fetch so application fallback catches cannot swallow them.
  for (const r of started) {
    expect(r.ms, `${r.kind}/${r.id} deadline`).toBe(r.kind==='youtube' || r.kind==='newsletter' ? 10000 : 8000);
    expect(controllers.some(c=>c.signal===r.signal), `${r.kind}/${r.id} owned signal`).toBe(true);
  }
  expect(new Set(started.map(r=>r.signal)).size).toBe(started.length);
  if (ym === 'timeout' && sm === 'ok') expect(events.indexOf('newsletter:resolved')).toBeLessThan(events.indexOf('youtube:timeout'));
  if (sm === 'timeout' && ym === 'ok') expect(events.indexOf('youtube:resolved')).toBeLessThan(events.indexOf('newsletter:timeout'));
  expect(deadlines.every(ms => ms === 10000 || ms === 8000)).toBe(true);
  expect(newsletter.response.status).toBe(200); expect(youtube.response.status).toBe(200); expect(unexpected).toEqual([]);
  expect(deadlines.filter(ms=>ms===10000)).toHaveLength(2);
  if (ym === 'ok' || ym.endsWith('-timeout')) { expect(deadlines.filter(ms=>ms===8000)).toHaveLength(6); expect(events.filter(e=>e==='oembed:start')).toHaveLength(3); expect(events.filter(e=>e==='shorts:start')).toHaveLength(3); }
  for (const i of [1,2,3]) expect(youtube.body.includes('Fixture video '+i)).toBe(ym==='ok' || ym.endsWith('-timeout'));
  if (ym === 'timeout' || ym === '500' || ym === 'abort') checkFeatured(youtube.body);
  expect(newsletter.body.includes('Fixture essay')).toBe(sm==='ok');
  expect(shellBody.includes('Fixture video') || shellBody.includes('Fixture essay')).toBe(false);
  // Each CTA must be in the shell fallback and, separately, in the island response that replaces it.
  for (const href of [channel,subscribe]) expect(shellBody).toContain(`href="${href}"`);
  expect(youtube.body).toContain(`href="${channel}"`);
  expect(newsletter.body).toContain(`href="${subscribe}"`);
  for (const href of ['/blog','/talks','/projects','/book','/about']) expect(body).toContain(`href="${href}"`);
  // Destination navigation is exercised by the browser suite, not fabricated here.
});
