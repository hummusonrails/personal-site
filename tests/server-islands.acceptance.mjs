// Acceptance harness for the homepage feed islands. Run from the repository
// root after a Node 22 production build:
//   node tests/server-islands.acceptance.mjs          scenarios
//   node tests/server-islands.acceptance.mjs cross    build A paths against build B
// Every outbound fetch is answered by a fixture; an unexpected URL throws.
import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';

const root = process.cwd();
const ARTIFACTS = '/tmp/site-120';
fs.mkdirSync(ARTIFACTS, { recursive: true });

const CHANNEL_HREF = 'href="https://www.youtube.com/@HummusOnRails"';
const SUBSCRIBE_HREF = 'href="https://codeplusconduct.substack.com/subscribe"';
const SUCCESS = 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400';
const DEGRADED = 'public, max-age=0, s-maxage=60, stale-while-revalidate=60';

const ytFeed = '<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">'
  + [1, 2, 3].map((i) => `<entry><yt:videoId>fixture${i}</yt:videoId><title>Video fixture ${i}</title><published>2026-11-28T00:00:00Z</published></entry>`).join('')
  + '</feed>';
const ytEmpty = '<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"><title>Learn with Ben</title></feed>';
const ytGarbled = '<?xml version="1.0"?><feed><entry><title>No id or date</title></entry></feed>';
const subFeed = '<?xml version="1.0"?><rss version="2.0"><channel><title>Code and Conduct</title><item><title>Essay fixture</title><link>https://example.com/essay</link><pubDate>Sat, 28 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>';
const subEmpty = '<?xml version="1.0"?><rss version="2.0"><channel><title>Code and Conduct</title></channel></rss>';
const subGarbled = '<?xml version="1.0"?><rss version="2.0"><channel><item><description>No title, link or date</description></item></channel></rss>';
const htmlPage = '<!doctype html><html><body>Before you continue</body></html>';
// Bodies cut off mid-transfer: the bare openers, and a full feed sliced
// partway through its last entry.
const ytTruncated = '<feed><entry>';
const subTruncated = '<rss><channel><item>';
const ytCut = ytFeed.slice(0, ytFeed.lastIndexOf('<title>'));
const subCut = subFeed.slice(0, subFeed.lastIndexOf('<link>'));
// Root closed, but one entry is never closed.
const ytUnclosed = ytFeed.replace(/<\/entry><\/feed>$/, '</feed>');
const subUnclosed = subFeed.replace('</item></channel>', '</channel>');
// Valid feeds whose CDATA and comments quote feed markup. The quoted tags are
// text, not structure: every entry still renders with the success policy.
const ytLiteral = ytFeed
  .replace('</entry>', '<media:description><![CDATA[Literal XML example: <entry id="example"> and </entry>]]></media:description></entry><!-- Literal XML example: <entry id="example"> -->');
const subLiteral = subFeed
  .replace('</pubDate>', '</pubDate><description><![CDATA[Literal XML example: <item id="example"> and </item>]]></description><!-- <item id="example"> -->');
// Bodies cut off inside a CDATA section: the root closer is never reached.
const ytOpenCdata = ytLiteral.slice(0, ytLiteral.indexOf(' and </entry>'));
const subOpenCdata = subLiteral.slice(0, subLiteral.indexOf(' and </item>'));

// Each scenario names how each feed behaves and what each island must show.
//   yt/sub: ok | slow | fail503 | html200 | garbled200 | empty200
const SCENARIOS = [
  { name: 'fast', yt: 'ok', sub: 'ok' },
  { name: 'yt-slow', yt: 'slow', sub: 'ok' },
  { name: 'sub-slow', yt: 'ok', sub: 'slow' },
  { name: 'yt-fail', yt: 'fail503', sub: 'ok' },
  { name: 'sub-fail', yt: 'ok', sub: 'fail503' },
  { name: 'yt-html200', yt: 'html200', sub: 'ok' },
  { name: 'sub-html200', yt: 'ok', sub: 'html200' },
  { name: 'yt-garbled200', yt: 'garbled200', sub: 'ok' },
  { name: 'sub-garbled200', yt: 'ok', sub: 'garbled200' },
  { name: 'yt-truncated200', yt: 'truncated200', sub: 'ok' },
  { name: 'sub-truncated200', yt: 'ok', sub: 'truncated200' },
  { name: 'yt-cut200', yt: 'cut200', sub: 'ok' },
  { name: 'sub-cut200', yt: 'ok', sub: 'cut200' },
  { name: 'yt-unclosed200', yt: 'unclosed200', sub: 'ok' },
  { name: 'sub-unclosed200', yt: 'ok', sub: 'unclosed200' },
  { name: 'yt-opencdata200', yt: 'opencdata200', sub: 'ok' },
  { name: 'sub-opencdata200', yt: 'ok', sub: 'opencdata200' },
  { name: 'yt-literal200', yt: 'literal200', sub: 'ok' },
  { name: 'sub-literal200', yt: 'ok', sub: 'literal200' },
  { name: 'yt-empty200', yt: 'empty200', sub: 'ok' },
  { name: 'sub-empty200', yt: 'ok', sub: 'empty200' },
  { name: 'recovered', yt: 'ok', sub: 'ok' },
];
const DEGRADED_BEHAVIORS = new Set(['slow', 'fail503', 'html200', 'garbled200', 'truncated200', 'cut200', 'unclosed200', 'opencdata200']);
const CONTENT_BEHAVIORS = new Set(['ok', 'literal200']);

let scenario = SCENARIOS[0];
const events = [];
const t0 = performance.now();
const now = () => +(performance.now() - t0).toFixed(1);

function classify(url) {
  if (url.includes('/feeds/videos.xml')) return 'rss';
  if (url.includes('/oembed?')) return 'oembed';
  if (url.includes('/shorts/')) return 'classification';
  if (url === 'https://codeplusconduct.substack.com/feed') return 'substack';
  return null;
}

function holdUntilAbort(kind, signal, resolveAfterMs) {
  return new Promise((resolve, reject) => {
    let timer;
    const abort = () => { clearTimeout(timer); events.push({ kind, outcome: 'abort', at: now() }); reject(signal.reason); };
    signal.addEventListener('abort', abort, { once: true });
    if (resolveAfterMs) timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, resolveAfterMs);
  });
}

globalThis.fetch = async (input, opts = {}) => {
  const url = String(input);
  const kind = classify(url);
  assert(kind, `unexpected outbound ${url}`);
  events.push({ kind, outcome: 'start', at: now() });
  const behavior = kind === 'substack' ? scenario.sub : scenario.yt;

  // Slow YouTube: RSS answers just inside its 10s deadline, then every oEmbed
  // and classification request is held until its own 8s timeout fires.
  if (behavior === 'slow') await holdUntilAbort(kind, opts.signal, kind === 'rss' ? 9900 : 0);

  let status = 200;
  let body = '{}';
  if (kind === 'classification') status = 303;
  if (kind === 'rss' || kind === 'substack') {
    const feeds = kind === 'rss'
      ? { ok: ytFeed, slow: ytFeed, html200: htmlPage, garbled200: ytGarbled, truncated200: ytTruncated, cut200: ytCut, unclosed200: ytUnclosed, opencdata200: ytOpenCdata, literal200: ytLiteral, empty200: ytEmpty }
      : { ok: subFeed, html200: htmlPage, garbled200: subGarbled, truncated200: subTruncated, cut200: subCut, unclosed200: subUnclosed, opencdata200: subOpenCdata, literal200: subLiteral, empty200: subEmpty };
    if (behavior === 'fail503') { status = 503; body = ''; } else body = feeds[behavior];
  }
  events.push({ kind, outcome: status === 503 ? 'failure' : 'response', at: now() });
  return new Response(body, { status });
};

const { default: app } = await import(`${root}/.vercel/output/functions/_render.func/dist/server/entry.mjs`);
const server = http.createServer(async (req, res) => {
  try {
    const r = await app.fetch(new Request(`http://localhost${req.url}`));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    for await (const chunk of r.body ?? []) res.write(chunk);
    res.end();
  } catch (e) {
    res.writeHead(500);
    res.end(String(e));
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

// Loopback time to the first response-body chunk: uncached origin render
// cost, not edge TTFB.
const get = (path) => new Promise((resolve, reject) => {
  const start = performance.now();
  let first;
  let body = '';
  http.get({ host: '127.0.0.1', port: server.address().port, path }, (r) => {
    r.on('data', (b) => { first ??= performance.now(); body += b; });
    r.on('end', () => resolve({
      body, status: r.statusCode, cache: r.headers['cache-control'],
      firstChunkMs: +((first ?? performance.now()) - start).toFixed(2),
      totalMs: +(performance.now() - start).toFixed(2),
    }));
  }).on('error', reject);
});

function assertShell(shell) {
  assert.equal(shell.status, 200);
  assert(shell.firstChunkMs < 200, `shell first chunk ${shell.firstChunkMs}ms`);
  assert(shell.body.includes(CHANNEL_HREF), 'shell channel link');
  assert.equal(shell.body.match(/class="yt-card"/g)?.length, 3, 'shell has working video cards without JavaScript');
  assert(shell.body.includes(SUBSCRIBE_HREF), 'shell subscribe link');
  assert.equal(events.length, 0, 'shell must not fetch feeds');
}

function islandPaths(html) {
  const paths = [...new Set([...html.matchAll(/\/_server-islands\/[^"'\s<]+/g)].map((m) => m[0].replaceAll('&amp;', '&')))];
  assert.equal(paths.length, 2);
  const sub = paths.find((p) => p.startsWith('/_server-islands/SubstackFeed?'));
  const yt = paths.find((p) => p.startsWith('/_server-islands/YouTubeFeed?'));
  assert(sub && yt);
  for (const p of paths) assert.equal(new URL(p, 'http://localhost').searchParams.get('p'), '');
  return { paths, sub, yt };
}

const of = (kind, outcome) => events.filter((e) => e.kind === kind && e.outcome === outcome).map((e) => e.at);

// Phases run RSS, then all oEmbed checks together, then all classifications
// together. Serial fetching or a moved phase boundary breaks these.
function assertSlowYouTubeTrace() {
  const [rssResponse] = of('rss', 'response');
  const [rssStart] = of('rss', 'start');
  const oStart = of('oembed', 'start'), oAbort = of('oembed', 'abort');
  const cStart = of('classification', 'start'), cAbort = of('classification', 'abort');
  assert(rssResponse - rssStart >= 9800, 'RSS returns near its deadline');
  assert.equal(oStart.length, 3); assert.equal(oAbort.length, 3);
  assert.equal(cStart.length, 3); assert.equal(cAbort.length, 3);
  assert(Math.min(...oStart) >= rssResponse, 'oEmbed starts after RSS');
  assert(Math.max(...oStart) < Math.min(...oAbort), 'oEmbed checks overlap');
  assert(Math.max(...oStart) - Math.min(...oStart) < 100, 'oEmbed checks start together');
  assert(Math.min(...oAbort) - Math.min(...oStart) >= 7900, 'oEmbed held to its 8s timeout');
  assert(Math.min(...cStart) >= Math.max(...oAbort), 'classification starts after oEmbed');
  assert(Math.max(...cStart) < Math.min(...cAbort), 'classifications overlap');
  assert(Math.max(...cStart) - Math.min(...cStart) < 100, 'classifications start together');
  assert(Math.min(...cAbort) - Math.min(...cStart) >= 7900, 'classification held to its 8s timeout');
}

try {
  events.length = 0;
  const shell = await get('/');
  assertShell(shell);
  fs.writeFileSync(`${ARTIFACTS}/shell.html`, shell.body);
  const { paths, sub, yt } = islandPaths(shell.body);
  console.log('shell', JSON.stringify({ status: shell.status, firstChunkMs: shell.firstChunkMs, bytes: shell.body.length, cache: shell.cache }));

  if (process.argv[2] === 'cross') {
    for (const p of paths) {
      const r = await get(p);
      console.log('same-build', JSON.stringify({ path: p.split('?')[0], status: r.status }));
      assert.equal(r.status, 200, 'same-build control');
    }
    const old = JSON.parse(fs.readFileSync(`${ARTIFACTS}/saved-paths-A.json`, 'utf8'));
    assert.equal(old.length, 2);
    for (const p of old) {
      assert(!paths.includes(p), 'build B must not reuse build A island URLs');
      const r = await get(p);
      console.log('cross-build', JSON.stringify({ path: p.split('?')[0], status: r.status, bytes: r.body.length }));
      assert.equal(r.status, 400);
    }
  } else {
    fs.writeFileSync(`${ARTIFACTS}/paths-A.json`, JSON.stringify(paths));
    for (scenario of SCENARIOS) {
      events.length = 0;
      const pageShell = await get('/');
      assertShell(pageShell);

      let ytDone = false, subDone = false;
      const order = [];
      const yp = get(yt).then((r) => { ytDone = true; order.push('youtube'); return r; });
      const sp = get(sub).then((r) => { subDone = true; order.push('substack'); return r; });
      if (scenario.yt === 'slow') { await sp; assert(!ytDone, 'Substack completes while YouTube pending'); }
      if (scenario.sub === 'slow') { await yp; assert(!subDone, 'YouTube completes while Substack pending'); }
      const [y, s] = await Promise.all([yp, sp]);

      assert.equal(y.status, 200);
      assert.equal(s.status, 200);
      assert(y.body.includes(CHANNEL_HREF), 'terminal channel link');
      assert(s.body.includes(SUBSCRIBE_HREF), 'terminal subscribe link');
      assert.equal(y.cache, DEGRADED_BEHAVIORS.has(scenario.yt) ? DEGRADED : SUCCESS, 'YouTube Cache-Control');
      assert.equal(s.cache, DEGRADED_BEHAVIORS.has(scenario.sub) ? DEGRADED : SUCCESS, 'Substack Cache-Control');
      assert.equal(y.body.includes('Video fixture'), CONTENT_BEHAVIORS.has(scenario.yt) || scenario.yt === 'slow', 'YouTube content');
      assert.equal(y.body.match(/class="yt-card"/g)?.length, 3, 'upstream errors must not erase the video cards');
      assert.equal(s.body.includes('Essay fixture'), CONTENT_BEHAVIORS.has(scenario.sub), 'Substack content');
      if (scenario.yt === 'slow') assertSlowYouTubeTrace();
      if (scenario.yt === 'literal200') {
        for (const i of [1, 2, 3]) assert(y.body.includes(`Video fixture ${i}`), `literal feed keeps video ${i}`);
      }
      if (scenario.sub === 'literal200') {
        assert(s.body.includes('Literal XML example: &lt;item'), 'literal feed keeps the original CDATA text as the subtitle');
      }

      console.log(JSON.stringify({
        scenario: scenario.name, shellFirstChunkMs: pageShell.firstChunkMs, order,
        youtube: { ms: y.totalMs, cache: y.cache === SUCCESS ? 'success' : 'degraded' },
        substack: { ms: s.totalMs, cache: s.cache === SUCCESS ? 'success' : 'degraded' },
        ...(scenario.yt === 'slow' ? { events } : {}),
      }));
    }
  }
} finally {
  server.close();
}
