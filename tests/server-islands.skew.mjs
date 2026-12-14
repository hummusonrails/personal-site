// Shared-key and deployment-ID checks for the homepage feed islands.
// Run from the repository root on Node 22:
//   node tests/server-islands.skew.mjs
//
// Copies the repository's source files into a private (0700) build root in
// the system temp directory, with each installed package linked in but the
// Astro and Vite caches kept private, and builds the site there several times
// with disposable keys from `astro create-key`. The checkout's own .vercel,
// dist, .astro and node_modules caches are never read or written. Every
// build is snapshotted inside the build root, served on loopback with fixture
// feeds, and each build's island requests are replayed against the others.
// Key values are never printed, and build diagnostics are redacted before
// they reach the terminal. The server bundles embed the key, so on exit, on
// failure and on SIGINT, SIGTERM or SIGHUP the harness stops every child
// process group, waits until no process in any group is left, then deletes
// the whole build root.
// SIGKILL cannot be caught; after one, delete $TMPDIR/skew-* by hand.
import { spawn, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const repo = process.cwd();
// Set in main(); every path the builds touch lives under buildRoot.
let buildRoot;
let ASTRO_BIN;
const secrets = [];
// Every child process, tracked from the moment it is spawned, mapped to a
// promise that settles when it exits.
const children = new Map();
// Process group ids still holding at least one process.
const groups = new Set();
// Set once a signal handler has started cleanup.
let stopping = false;
let cleaning;
const NODE_MODULES_CACHES = new Set(['.astro', '.vite', '.vite-temp', '.vitest-cache', '.cache']);
const CHANNEL_HREF = 'href="https://www.youtube.com/@HummusOnRails"';
const SUBSCRIBE_HREF = 'href="https://codeplusconduct.substack.com/subscribe"';
const SUCCESS = 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400';
const SYNTHETIC_ID = 'dpl_synthetic144test';

const ytFeed = '<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">'
  + [1, 2, 3].map((i) => `<entry><yt:videoId>fixture${i}</yt:videoId><title>Video fixture ${i}</title><published>2026-11-28T00:00:00Z</published></entry>`).join('')
  + '</feed>';
const subFeed = '<?xml version="1.0"?><rss version="2.0"><channel><title>Code and Conduct</title><item><title>Essay fixture</title><link>https://example.com/essay</link><pubDate>Sat, 28 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>';

// Serve mode: one build per process, so no two builds share module state.
if (process.argv[2] === 'serve') {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/feeds/videos.xml')) return new Response(ytFeed);
    if (url.includes('/oembed?')) return new Response('{}');
    if (url.includes('/shorts/')) return new Response('', { status: 303 });
    if (url === 'https://codeplusconduct.substack.com/feed') return new Response(subFeed);
    throw new Error(`unexpected outbound ${url}`);
  };
  const entry = serverEntry(process.argv[3]);
  const { default: app } = await import(entry);
  const server = http.createServer(async (req, res) => {
    try {
      const r = await app.fetch(new Request(`http://localhost${req.url}`, { headers: req.headers }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      for await (const chunk of r.body ?? []) res.write(chunk);
      res.end();
    } catch (e) {
      res.writeHead(500);
      res.end(String(e));
    }
  });
  server.listen(0, '127.0.0.1', () => console.log(JSON.stringify({ port: server.address().port })));
} else {
  try {
    await main();
  } catch (e) {
    // After a signal, the handler finishes cleanup and sets the exit code.
    if (!stopping) {
      process.stderr.write(`${redact(String(e?.stack ?? e))}\n`);
      process.exitCode = 1;
    }
  }
}

// The adapter computes the entry path relative to the common parent of
// traced files. An isolated build with linked dependencies can have a
// different parent from a checkout. Use the handler Vercel actually runs.
function serverEntry(out) {
  const dir = path.join(out, 'functions/_render.func');
  const { handler } = JSON.parse(fs.readFileSync(path.join(dir, '.vc-config.json'), 'utf8'));
  const entry = path.resolve(dir, handler);
  assert(entry.startsWith(dir + path.sep) && fs.existsSync(entry), 'packaged Vercel handler exists');
  return entry;
}

function redact(text) {
  let out = text;
  for (const s of secrets) out = out.split(s).join('[redacted key]');
  return out.replace(/ASTRO_KEY=\S+/g, 'ASTRO_KEY=[redacted]');
}

// Every progress line goes through redact() as one complete string.
function log(label, value) {
  console.log(redact(`${label} ${JSON.stringify(value)}`));
}

// Response-derived values are printed only when they equal the synthetic ID.
function shown(v) {
  return v === SYNTHETIC_ID ? v : `[${String(v).length} chars]`;
}

function removeBuildRoot() {
  if (buildRoot) fs.rmSync(buildRoot, { recursive: true, force: true });
}

// Each child runs in its own process group, so esbuild and any other
// descendants are stopped with it. The group id stays in `groups` after the
// leader exits, until no process in the group is left.
// Refuses once shutdown has begun, so no child can start after cleanup has
// taken its list. A child that fails to spawn settles with status null.
function launch(args, opts) {
  if (stopping) throw new Error('shutting down');
  const child = spawn(process.execPath, args, { ...opts, detached: true });
  if (child.pid) groups.add(child.pid);
  const exited = new Promise((resolve) => {
    child.once('exit', (code) => resolve(code));
    child.once('error', () => resolve(null));
  }).then((code) => { children.delete(child); return code; });
  children.set(child, exited);
  return child;
}

function signalGroup(pgid, sig) {
  try { process.kill(-pgid, sig); } catch { /* group already gone */ }
}

// True while any process, leader or descendant, remains in the group.
function groupAlive(pgid) {
  try {
    process.kill(-pgid, 0);
    return true;
  } catch (e) {
    return e.code !== 'ESRCH';
  }
}

// Stops every child process group and resolves only once each leader has
// exited and each group is empty, so nothing can write into the build root
// after it is removed. Escalation runs on a clock while leaders are still
// pending: groups still alive after 5s get SIGKILL, and if any leader or
// group member outlives that by another 5s, cleanup throws and leaves the
// root in place.
async function stopChildren() {
  const pgids = [...groups];
  let pending = children.size;
  for (const exited of children.values()) exited.then(() => { pending -= 1; });
  for (const pgid of pgids) signalGroup(pgid, 'SIGTERM');
  const started = Date.now();
  let killed = false;
  for (;;) {
    for (const pgid of pgids) if (!groupAlive(pgid)) groups.delete(pgid);
    if (pending === 0 && !pgids.some((pgid) => groups.has(pgid))) return;
    const elapsed = Date.now() - started;
    if (!killed && elapsed >= 5000) {
      killed = true;
      for (const pgid of pgids) if (groups.has(pgid)) signalGroup(pgid, 'SIGKILL');
    }
    if (elapsed >= 10000) throw new Error('child process outlived SIGKILL; build root left in place');
    await new Promise((r) => setTimeout(r, 50));
  }
}

// One cleanup per run, shared by the signal handler and main's finally.
function cleanup() {
  cleaning ??= stopChildren().then(removeBuildRoot);
  return cleaning;
}

// The repository's tracked and unignored files, so .env files, build output
// and caches stay behind and each build sees only what its row sets.
function makeBuildRoot() {
  buildRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'skew-')));
  fs.chmodSync(buildRoot, 0o700);
  const ls = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: repo, encoding: 'utf8' });
  assert.equal(ls.status, 0, 'git ls-files lists the source files');
  const files = ls.stdout.split('\0').filter((f) => f && !f.startsWith('node_modules/') && f !== 'node_modules');
  assert(files.includes('astro.config.mjs') && files.includes('package.json'), 'source list includes the Astro config');
  for (const f of files) {
    const src = path.join(repo, f);
    if (!fs.existsSync(src)) continue;
    fs.mkdirSync(path.dirname(path.join(buildRoot, f)), { recursive: true });
    fs.cpSync(src, path.join(buildRoot, f), { verbatimSymlinks: true });
  }
  // A real node_modules whose entries link to the installed packages, so
  // Astro's and Vite's caches are written inside the build root.
  const modules = fs.realpathSync(path.join(repo, 'node_modules'));
  fs.mkdirSync(path.join(buildRoot, 'node_modules'));
  for (const entry of fs.readdirSync(modules)) {
    if (!NODE_MODULES_CACHES.has(entry)) fs.symlinkSync(path.join(modules, entry), path.join(buildRoot, 'node_modules', entry));
  }
  fs.mkdirSync(path.join(buildRoot, 'snapshots'), { mode: 0o700 });
  ASTRO_BIN = path.join(buildRoot, 'node_modules/astro/bin/astro.mjs');
}

function createKey() {
  const r = spawnSync(process.execPath, [ASTRO_BIN, 'create-key'], { cwd: buildRoot, encoding: 'utf8', env: cleanEnv() });
  const key = /ASTRO_KEY=(\S+)/.exec(`${r.stdout}${r.stderr}`)?.[1];
  if (key) secrets.push(key);
  assert(r.status === 0 && Boolean(key), 'astro create-key produced a key');
  return key;
}

// Build environment with no inherited key or Vercel settings, so each build
// sees only what its row sets.
function cleanEnv(extra = {}) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k === 'ASTRO_KEY' || k.startsWith('VERCEL')) delete env[k];
  return { ...env, ...extra };
}

// Asynchronous, so a signal handler can run and stop the build mid-way.
async function build(name, env) {
  const log = path.join(buildRoot, 'snapshots', `build-${name}.log`);
  const fd = fs.openSync(log, 'w', 0o600);
  const started = Date.now();
  let status;
  try {
    const child = launch([ASTRO_BIN, 'build'], { cwd: buildRoot, env: cleanEnv(env), stdio: ['ignore', fd, fd] });
    status = await children.get(child);
  } finally {
    fs.closeSync(fd);
  }
  if (status !== 0) {
    if (stopping) throw new Error(`build ${name} stopped`);
    process.stderr.write(`${redact(fs.readFileSync(log, 'utf8').split('\n').slice(-40).join('\n'))}\n`);
    throw new Error(`build ${name} failed`);
  }
  const out = path.join(buildRoot, 'snapshots', name);
  fs.cpSync(path.join(buildRoot, '.vercel/output'), out, { recursive: true, verbatimSymlinks: true });
  return { out, ms: Date.now() - started };
}

function serve(out) {
  const child = launch([new URL(import.meta.url).pathname, 'serve', out], { cwd: buildRoot, env: cleanEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
  // Keys never contain a newline, so redacting whole lines catches a key
  // split across stderr chunks.
  readline.createInterface({ input: child.stderr }).on('line', (line) => process.stderr.write(`${redact(line)}\n`));
  return new Promise((resolve, reject) => {
    child.once('error', () => reject(new Error(`server for ${path.basename(out)} failed to start`)));
    child.once('exit', (code) => reject(new Error(`server for ${path.basename(out)} exited ${code}`)));
    readline.createInterface({ input: child.stdout }).once('line', (line) => {
      const port = /^\{"port":(\d+)\}$/.exec(line)?.[1];
      if (port) resolve({ child, port: Number(port) });
      else reject(new Error(`server for ${path.basename(out)} did not report a port`));
    });
  });
}

async function get(port, p, headers = {}) {
  const r = await fetch(`http://127.0.0.1:${port}${p}`, { headers });
  return { status: r.status, cache: r.headers.get('cache-control'), type: r.headers.get('content-type'), body: await r.text() };
}

function islands(html) {
  const scripts = [...html.matchAll(/<script type="module" data-astro-rerun data-island-id="[^"]+">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 2, 'two island scripts');
  const urls = scripts.map((s) => JSON.parse(/fetch\(("[^"]+")/.exec(s)[1]));
  const yt = urls.find((u) => u.startsWith('/_server-islands/YouTubeFeed?'));
  const sub = urls.find((u) => u.startsWith('/_server-islands/SubstackFeed?'));
  assert(yt && sub, 'component identities YouTubeFeed and SubstackFeed');
  for (const u of urls) {
    const q = new URL(u, 'http://localhost').searchParams;
    assert(q.get('p') === '', 'zero props');
    assert(q.get('s') === '', 'no slots');
    assert(q.get('e'), 'encrypted component export');
  }
  return { scripts, yt, sub };
}

// Runs the generated inline island script with a recording fetch, so the
// headers checked are the ones the shipped code sends.
async function runIslandScript(body) {
  assert(!/\bimport\b/.test(body), 'island script has no imports');
  const calls = [];
  const AsyncFunction = (async () => {}).constructor;
  const recordingFetch = async (url, init = {}) => {
    calls.push({ url, headers: Object.fromEntries(new Headers(init.headers)), method: init.method ?? 'GET' });
    return new Response('');
  };
  await new AsyncFunction('fetch', 'Headers', 'replaceServerIsland', body)(recordingFetch, Headers, () => {});
  assert.equal(calls.length, 1, 'one island fetch');
  return calls[0];
}

function assertContent(label, yt, sub) {
  for (const [r, name] of [[yt, 'YouTube'], [sub, 'Substack']]) {
    assert(r.status === 200, `${label} ${name} status ${r.status}`);
    assert(r.type?.split(';')[0] === 'text/html', `${label} ${name} content-type`);
    assert(r.cache === SUCCESS, `${label} ${name} Cache-Control`);
  }
  for (const i of [1, 2, 3]) assert(yt.body.includes(`Video fixture ${i}`), `${label} YouTube renders Video fixture ${i}`);
  assert(yt.body.includes(CHANNEL_HREF), `${label} YouTube channel link`);
  assert(sub.body.includes('Essay fixture'), `${label} Substack renders Essay fixture`);
  assert(sub.body.includes(SUBSCRIBE_HREF), `${label} Substack subscribe link`);
}

function summary(r) {
  return { status: r.status, bytes: r.body.length, cache: r.cache === SUCCESS ? 'success' : shown(r.cache) };
}

// Existence and mtime of the checkout's own build directories, compared
// before and after the run to show the harness never wrote to them.
function checkoutOutputState() {
  return Object.fromEntries(['.vercel', '.vercel/output', 'dist', '.astro'].map((d) => {
    const st = fs.statSync(path.join(repo, d), { throwIfNoEntry: false });
    return [d, st ? st.mtimeMs : null];
  }));
}

// The `dpl` query values of each asset URL in a shell, in any position.
function assetDpl(html) {
  const urls = [...html.matchAll(/["'(\s](\/_astro\/[^"'\s>)]+)/g)].map((m) => m[1].replaceAll('&amp;', '&'));
  return urls.map((u) => new URL(u, 'http://localhost').searchParams.getAll('dpl'));
}

async function main() {
  assert(process.versions.node.startsWith('22.'), `Node 22 required, running ${process.version}`);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, async () => {
      if (stopping) return;
      stopping = true;
      try {
        await cleanup();
      } catch (e) {
        process.stderr.write(`${redact(String(e?.message ?? e))}\n`);
      }
      process.exit(128 + os.constants.signals[sig]);
    });
  }
  const checkoutBefore = checkoutOutputState();
  try {
    makeBuildRoot();
    const shared = createKey();
    const other = createKey();
    assert(shared !== other, 'disposable keys differ');
    log('keys', { generated: 2, distinct: true, values: 'not printed' });

    // A and B: separate builds of this commit with one shared key.
    // C: a different key. R: no key, so Astro makes a random one.
    // S1 to S3: the shared key with skew protection and deployment ID toggled.
    const ROWS = {
      A: { ASTRO_KEY: shared },
      B: { ASTRO_KEY: shared },
      C: { ASTRO_KEY: other },
      R: {},
      S1: { ASTRO_KEY: shared, VERCEL_SKEW_PROTECTION_ENABLED: '1', VERCEL_DEPLOYMENT_ID: SYNTHETIC_ID },
      S2: { ASTRO_KEY: shared, VERCEL_SKEW_PROTECTION_ENABLED: '1' },
      S3: { ASTRO_KEY: shared, VERCEL_DEPLOYMENT_ID: SYNTHETIC_ID },
    };
    const b = {};
    for (const [name, env] of Object.entries(ROWS)) {
      b[name] = await build(name, env);
      const serverDir = path.dirname(serverEntry(b[name].out));
      const embeds = (key) => fs.readdirSync(serverDir, { recursive: true })
        .some((f) => f.endsWith('.mjs') && fs.readFileSync(path.join(serverDir, f), 'utf8').includes(key));
      b[name].embedsShared = embeds(shared);
      b[name].embedsOther = embeds(other);
      log('build', {
        name, ms: b[name].ms, key: env.ASTRO_KEY === shared ? 'shared' : env.ASTRO_KEY === other ? 'other' : 'random',
        skewEnv: env.VERCEL_SKEW_PROTECTION_ENABLED ?? 'unset', deploymentId: env.VERCEL_DEPLOYMENT_ID ? 'synthetic' : 'unset',
        serverBundleEmbedsKey: env.ASTRO_KEY ? (env.ASTRO_KEY === shared ? b[name].embedsShared : b[name].embedsOther) : null,
      });
    }
    assert(b.A.embedsShared && !b.A.embedsOther && b.C.embedsOther && !b.C.embedsShared && !b.R.embedsShared && !b.R.embedsOther,
      'each server bundle embeds only its own key');

    for (const name of Object.keys(ROWS)) {
      const s = await serve(b[name].out);
      b[name].port = s.port;
      const shell = await get(s.port, '/');
      assert.equal(shell.status, 200, `${name} shell`);
      assert(shell.body.includes(CHANNEL_HREF) && shell.body.includes(SUBSCRIBE_HREF), `${name} shell fallback links`);
      assert(!shell.body.includes(shared) && !shell.body.includes(other), `${name} shell does not carry a key`);
      b[name].shell = shell.body;
      Object.assign(b[name], islands(shell.body));
    }
    assert(b.A.yt !== b.B.yt, 'A and B issue distinct ciphertexts');
    assert(b.A.sub !== b.B.sub, 'A and B issue distinct ciphertexts');

    // Same-build controls.
    for (const name of ['A', 'B', 'C', 'R', 'S1', 'S2', 'S3']) {
      const yt = await get(b[name].port, b[name].yt);
      const sub = await get(b[name].port, b[name].sub);
      assertContent(`${name}->${name}`, yt, sub);
      log('same-build', { shell: name, server: name, youtube: summary(yt), substack: summary(sub) });
    }

    // Shared key: old shells against the new build, and rollback.
    for (const [from, to] of [['A', 'B'], ['B', 'A'], ['A', 'S1'], ['S1', 'A']]) {
      const yt = await get(b[to].port, b[from].yt);
      const sub = await get(b[to].port, b[from].sub);
      assertContent(`${from}->${to}`, yt, sub);
      log('shared-key', {
        shell: from, server: to, youtube: summary(yt), substack: summary(sub),
        content: { videos: [1, 2, 3].filter((i) => yt.body.includes(`Video fixture ${i}`)).length, essay: sub.body.includes('Essay fixture') },
      });
    }

    // Changed and random keys: exactly 400, never a crash or a missing route.
    for (const [from, to] of [['A', 'C'], ['C', 'A'], ['B', 'C'], ['R', 'A'], ['A', 'R']]) {
      for (const which of ['yt', 'sub']) {
        const r = await get(b[to].port, b[from][which]);
        assert.equal(r.status, 400, `${from}->${to} ${which} rejected`);
        assert(!r.body.includes('Video fixture') && !r.body.includes('Essay fixture'), `${from}->${to} ${which} renders no content`);
        log('key-mismatch', { shell: from, server: to, island: which === 'yt' ? 'YouTubeFeed' : 'SubstackFeed', status: r.status, bytes: r.body.length });
      }
    }

    // Deployment ID wiring in the generated island fetches.
    for (const [name, expectId] of [['A', false], ['S1', true], ['S2', false], ['S3', false]]) {
      const calls = [];
      for (const script of b[name].scripts) calls.push(await runIslandScript(script));
      const replays = {};
      for (const call of calls) {
        assert(call.method === 'GET', `${name} island uses GET`);
        assert(call.headers['x-deployment-id'] === (expectId ? SYNTHETIC_ID : undefined), `${name} x-deployment-id`);
        // The recorded URL must be one of this shell's two islands.
        const which = call.url === b[name].yt ? 'yt' : call.url === b[name].sub ? 'sub' : null;
        assert(which !== null, `${name} recorded fetch targets a shell island`);
        assert(!(which in replays), `${name} recorded fetches cover distinct islands`);
        // Replay the recorded request, headers included, against its own build.
        replays[which] = await get(b[name].port, call.url, call.headers);
      }
      assertContent(`${name} replay`, replays.yt, replays.sub);
      const perAsset = assetDpl(b[name].shell);
      const taggedOnce = perAsset.filter((v) => v.length === 1 && v[0] === SYNTHETIC_ID).length;
      const untagged = perAsset.filter((v) => v.length === 0).length;
      log('deployment-id', {
        build: name,
        islandFetchHeaders: calls.map((c) => Object.fromEntries(Object.entries(c.headers).map(([k, v]) => [k, shown(v)]))),
        replay: { youtube: summary(replays.yt), substack: summary(replays.sub) },
        assetUrls: perAsset.length, assetsWithOneSyntheticDpl: taggedOnce, assetsWithoutDpl: untagged,
        otherAssets: perAsset.length - taggedOnce - untagged,
      });
      assert(perAsset.length > 0, `${name} shell references /_astro assets`);
      if (expectId) assert(taggedOnce === perAsset.length, `${name} every asset carries exactly one dpl equal to the synthetic ID`);
      else assert(untagged === perAsset.length, `${name} no asset carries dpl`);
    }
    assert.deepEqual(checkoutOutputState(), checkoutBefore, 'checkout .vercel, dist and .astro untouched');
    log('checkout', { outputDirsUntouched: true });
    console.log('PASS');
  } finally {
    await cleanup();
    log('cleanup', { buildRootRemoved: !fs.existsSync(buildRoot ?? '') });
  }
}
