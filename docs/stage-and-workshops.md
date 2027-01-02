# The stage and workshops

## Content

- The front page in `src/pages/index.astro` serves the opening, talks, workshops, gallery and article links immediately. The newsletter and video feeds update in separate Astro server islands. Both ship with working fallback links.
- `src/components/stage/Opening.astro` selects the newest recorded talk from `src/content/talks`. Set an optional `city` in a talk’s frontmatter or in the talk editor to place it on the globe. Leave it blank for virtual events and unconfirmed venues. For a new destination, add its name, location and center coordinates once in `src/data/stops.ts`. The editor, globe and Miles Earned share that list. Restart the Astro dev server after adding a new city so the collection schema picks it up.
- `src/lib/appearances.ts` groups all visits to each city, showing the most recent YouTube talk first when available. Other appearances come after the talks. It also includes the RubyConf awards ceremony and the Caribbean Developers Conference appearance, each linked to its source. The talks archive keeps each presentation at a separate event, even when the title repeats.
- The portrait in `src/components/stage/Portrait.astro` uses a hand-drawn clip path fitted to `public/static/images/ben.jpeg`. The original photo and media downloads stay intact. Update the clip path when replacing the portrait. The separate background is `stage-lights.webp`. Gallery crops and captions come from `src/data/gallery.ts`. Astro generates responsive AVIF files at build time in `src/pages/previews/[file].ts`.
- After a change to the opening, run `node scripts/generate-site-og.mjs http://127.0.0.1:4321` with a local server running. This captures the 1200 × 630 sharing image with Chromium.
- `src/data/projects.json` lists the projects on `/projects`, greenberg.md, `llms.txt` and the site guide. Each entry has a release date, a live link and a repository. Entries with a `film` also appear on the homepage with a local panorama, a short caption, a running time and a direct link to the player. The `license` and optional `language` fields feed project searches and structured data. Check the repository’s `LICENSE` before setting a license. The guide currently includes MIT projects in its open source list.
- The public workshop directory uses `src/data/workshops.json`. Browser examples live in `src/data/experiments.ts`. Each example retains its original project link. The home page starts with Life. The workshop directory at `/projects` starts with the encrypted fleet. Both support the same fragments, such as `/#ruby` and `/projects#ruby`.

## Main sections

The six pages in `src/lib/scene.ts` share the home page masthead and use `src/styles/openings.css`. Each keeps its main links in the HTML. Components in `src/components/scenes` load only their own artwork and controls. The clock in `src/scripts/scenes/scene.ts` stops when a scene leaves the viewport, a dialog covers it or the tab is hidden. Pausing motion carries over to the next page in the same tab.

| Page | Content and rendering |
| --- | --- |
| Speaking | `Auditorium.astro` masks the original `about_image.png` over a generated lighting backdrop. Keep the clip path in sync with the photograph. The archive filters `src/content/talks` in the browser. |
| Writing | The front page turns the latest articles into paper textures. `print.ts` also draws the corresponding article illustrations. Search uses the workshop article index. |
| Workshops | `studio.ts` aligns the background to the active exercise. The fleet animation reads the result of each shot from the visible board. |
| Book | The model and reader in `Binding.astro` use the cover and table of contents. `VectorPlot.astro` uses the same cosine similarity function as the search workshop. |
| About | The `data-frame` values in `LengthBio.astro` correspond to photographs in `scenes/Portrait.astro`. The image changes as the relevant paragraph comes into view. |
| Media kit | `src/data/media.ts` supplies the filmstrip, gallery and ZIP. Keep the original photo dimensions accurate for the curved strip. Run the build to regenerate the archive from the original files and plain-text bios. |

## Rendering and controls

`src/scripts/stage/show.ts` measures the scenes during normal document scrolling. A sticky WebGL 2 canvas draws the light field and 34,560 points. The vertex shader changes their coordinates from a wave to a rotating globe to a grid. A build-time land mask uses Natural Earth data from world-atlas. Labels, navigation and calls to action are HTML. The gallery uses perspective transforms on real event photos.

Use the motion button to pause automatic motion. The initial setting follows the operating system. Explore the globe by dragging it, selecting a pin, using the arrow keys or opening the alphabetical city list. Type a letter in the list to jump between matching cities. Use the talk count to step through multiple visits. Without WebGL the route controls use a flat map, and the stage uses a 2D canvas. With scripting disabled the site exposes recordings, booking links and the source repositories directly.

The Game of Life board and the projection share one 40 × 24 buffer. **Light the stage** projects the current pattern. Tap, drag or use the arrow keys and Space to paint. **Copy link** encodes 960 bits of board state and an 18-bit rule table in a URL fragment. Opening the link starts paused at generation zero. Visitor code never travels in a link. Keep the curve in `src/lib/pattern.ts` aligned with `lights.vert.glsl`.

## What runs on the device

| Fragment | Implementation |
| --- | --- |
| `#life` | Rust evolves the cells. QuickJS evaluates a custom expression once for each of the 18 possible inputs. |
| `#fleet` | A worker encrypts an 8 × 8 board using Microsoft SEAL BFV, masks the selected slot and decrypts the shot result. Both sides and the keys live in the tab. The [original game](https://github.com/hummusonrails/confidential-battleship-arbitrum) uses Fhenix on Arbitrum. |
| `#algorithms` | Visitors edit and run four JavaScript programs in QuickJS and replay intermediate results. |
| `#ruby` | Visitors write a direction callback in mruby and pass the microphone between seats. The module imports no host functions. |
| `#badge` | A Rust module calls a Go registry directly through WebAssembly imports. Names and counts stay in memory until cleared or the page closes. |
| `#vectors` | TypeScript indexes public article titles, summaries and tags using TF-IDF. Rust computes cosine similarity. |
| `#pitgama` | Rust compares paired Hebrew phrases using edit distance. The Hebrew source is the public-domain Tanach with Text Only at [Sefaria](https://www.sefaria.org/Ecclesiastes.3.2-8?lang=bi). |
| `#dilemma` | Five rounds against a local opponent. The Rust scoring function returns half points. |
| `#bayes` | Rust computes the posterior probability of a broken build from test behavior. |
| `#miles` | Great-circle routes, a Rust balance and local events illustrate a contract interaction. |
| `#readability` | Local English syllable estimates feed two Flesch calculations in Rust. |
| `#x402` | An in-memory HTTP 402 exchange illustrates a retry with a mock signature and pretend credits. |

The shared Rust module has JavaScript fallbacks. Larger runtimes load on demand. QuickJS and mruby each run in a fresh worker per invocation with an execution timeout. Keep the editors disconnected from host bindings. Neither the exercises nor the site require a wallet or submit a transaction.

## Rebuild only when changing the native code

A normal Astro build uses the binaries in `public/wasm`. The following versions reproduce the local build environment.

1. Rust 1.94 with `rustup target add wasm32-unknown-unknown`. Run `npm run build:wasm` after editing `src/scripts/lab/workshop.rs` or `life.rs`.
2. Go 1.27.1 and the Rust target above. Run `npm run build:badge` to compile `registry.go` and `hello.rs`. The Go build uses the WASI reactor support described in [Extensible Wasm Applications with Go](https://go.dev/blog/wasmexport).
3. Ruby, Rake, a native C toolchain, the [mruby 4.1.1 release archive](https://github.com/mruby/mruby/releases/tag/4.1.1) and [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) for your host. Extract both archives outside this project and give the script their absolute paths. Use the release archive with Prism included.

```sh
MRUBY_ROOT=/path/to/mruby-4.1.1 \
WASI_SDK_PATH=/path/to/wasi-sdk-35.0-arm64-macos \
npm run build:mruby
```

The mruby source archive used here has SHA-256 `6cda5e4653568443f92006a0e46febd746098bd789ebac1feafa2498b953f299`. The macOS arm64 SDK archive has SHA-256 `257b6c4cf1fa06006418c59e7c53a5ccf7d7020a8f18698ddef5550c17db3109`. Other architectures have different SDK archives.

Vite bundles QuickJS and node-seal from the npm lockfile. Keep the ES module worker configuration and test the production asset URLs after upgrades. License texts live in `public/licenses` and `public/fonts/Anton-OFL.txt`.

## Verification

Run `npm run build` and `npm test -- --maxWorkers=2`. The WebAssembly tests exercise the actual binaries, compare fallbacks, check the Rust-to-Go imports, and play through an encrypted board. Follow the [browser instructions](../tests/browser/README.md) for Chromium and touch WebKit. Check production workers against the built static files as well as the development server. Manually check the full-motion transitions, touch drawing, focus outlines and the player on a real device when available.
