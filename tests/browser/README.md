# Visitor journey browser regression

Scope: the checked-out commit, real Astro app with deterministic outbound feed responses.
The runner prints `tested.sha` and `tested.clean` for the run and names production
`79874e4` separately as `comparisonBaseline`.
No `src/` fixture flags, no live external browser navigation, and no mail client launch.
External documents, including the player iframe, are controlled dependency fixtures.
Iframe boundary traversal and hit tests are not evidence of real YouTube playback.
Manual play/pause/seek and focus appearance remain board #57.

Use Node 22, Chromium and WebKit. Run the commands below from the project root.

```sh
npm ci
npx playwright install chromium webkit
ASTRO_TELEMETRY_DISABLED=1 NODE_OPTIONS="--import $PWD/tests/browser/server-preload.mjs" npm run dev -- --config tests/browser/astro.config.mjs --host 127.0.0.1 --port 4356
curl --fail http://127.0.0.1:4356/ > /dev/null # wait for a successful readiness response
npm run test:browser
npm run test:stage
npm run test:stage -- --webkit
npm run test:sections
npm run test:sections -- --webkit
npm run test:workshop
npm run test:workshop -- --webkit
npm run astro -- dev stop
```

The stage, sections and workshop scripts default to Chromium on desktop. The `--webkit`
option uses a narrow viewport and touch input. `BROWSER_BASE_URL` changes
the fixture origin. To verify the production workers and their Wasm paths,
serve `.vercel/output/static` on loopback after `npm run build`. Set
`WORKSHOP_ORIGIN=http://127.0.0.1:4361` for each workshop test if serving
on port 4361. The stage suite needs an Astro server because the home page
uses server rendering. Read the [implementation notes](../../docs/stage-and-workshops.md)
for the behaviors under test.

The sections suite tests the speaking archive, article search, workshop
navigation, book reader, vector diagram, biography photos and media downloads.
It checks motion preferences across navigations and opens all six pages with
scripts disabled. It also tests the writing and media previews without WebGL
and runs the book example without Wasm.

The browser config disables the development toolbar because it adds headings
and accesses local storage. Production configuration is unchanged.
Astro 7 starts a daemon. `NODE_OPTIONS` is necessary to propagate the test-only
preload into that daemon; plain `node --import ... astro dev` is insufficient.
Check the dev logs (`npx astro dev logs`, before stopping) for
`UNMATCHED_SERVER_REQUEST`: any occurrence invalidates the run.
`feed-fixtures.mjs` holds the three YouTube videos and three Substack posts the
preload serves. The reader journey checks every rendered card's title, link and
date against those records, so a server started without the preload fails it. The fixture interceptor rejects unknown server dependencies. Browser routes
serve controlled external documents and empty external assets, never live content.

The thumbnail checks also block the YouTube island and run with scripting
disabled. Each card must link to the matching video and the browser must
decode its local image. The talks page starts with a link to the recording.
The tests activate it with Enter before checking the player and verify that
switching recordings updates the one player on the page.

Other checks cover the skip link, the keyboard-operated site guide on a
320-pixel screen, shared guide links without scripts and blocked browser storage.

The runner reports every case independently, exits nonzero for any failure, and
prints computed body/navigation colour observations. Source theme expectations
come from global.css and journal.css. The menu collapses at 860px in journal.css,
and the editorial layout changes at 759px. The source content collection
provides the expected article metadata.
