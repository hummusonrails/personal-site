# Ben Greenberg’s personal site

The site uses [Astro](https://astro.build), TypeScript and Tailwind. It started from the [Tailwind Astro Starter Blog](https://github.com/wanoo21/tailwind-astro-starting-blog). The home page combines a live stage, talk recordings, hands-on workshops and a photo gallery with the latest writing and videos.

## Local development

Use Node 22. Run `npm ci` and `npm run dev`, then open [localhost:4321](http://localhost:4321/). The WebAssembly modules are checked in. A normal install, preview or deploy only needs the JavaScript toolchain.

| Command | Action |
| --- | --- |
| `npm run build` | Build the Vercel deployment in `.vercel/output` |
| `npm test -- --maxWorkers=2` | Test a **fresh build**, including generated HTML and WebAssembly |
| `npm run test:browser` | Check visitor journeys on the [fixture server](tests/browser/README.md) |
| `npm run test:stage` | Test the stage, keyboard controls, projection sharing and fallbacks |
| `npm run test:sections` | Test the six interactive sections, keyboard navigation and fallbacks |
| `npm run test:workshop` | Run all 12 examples in a browser |
| `npm run cups:models` | Export the cup models to `public/cups/models` |
| `npm run cups:images` | Render the cup share images, cards and icons |

## Editing the site

- [Stage and workshops](docs/stage-and-workshops.md) covers content, browser behavior, local builds and third-party licenses.
- `src/consts.js` holds site metadata and social links. `src/data/profile.ts` holds the shared public profile and credentials.
- `src/functions.ts` handles article sorting and filtering.

## Netilat yadayim cups

`/cups` is an order page for netilat yadayim cups, and `/admin/cups` is where orders, deposits, links, photos and its
analytics are managed. Prices, pesukim and letter colors are in `src/data/cups.json`; the Bit deposit link and pickup
address are set on the admin's Settings page (a Bit link left empty there falls back to `CUPS_PAY_LINK_BIT`). Orders, visits and photos are stored in the same Turso database as the
site analytics, in `cups_` tables created on first use.

## Code of Conduct

Please note that this project is released with a [Contributor Code of Conduct](CODE_OF_CONDUCT.md). By participating in this project you agree to abide by its terms.

## License

This project is under the [MIT License](LICENSE).
