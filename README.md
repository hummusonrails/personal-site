# Personal Portfolio Website

This is my personal portfolio website built with [Astro](https://astro.build) and utilizing the [Tailwind Astro Starter Blog template](https://github.com/wanoo21/tailwind-astro-starting-blog) for design.

## Usage

### Extend / Customize

`src/consts.ts` contains a list of constants that you can customize to your liking, including the blog title, description, author, social media links, etc.

`src/functions.ts` contains a list of functions that changes the default behavior of the template, including default post sorting and exclude draft posts.

### 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |
| `npm run cups:models`     | Exports the cup models to `public/cups/models`   |
| `npm run cups:images`     | Renders the cup share images, cards and icons    |

### Netilat yadayim cups

`/cups` is an order page for netilat yadayim cups, and `/admin/cups` is where orders, deposits, links, photos and its
analytics are managed. Prices, pesukim and letter colors are in `src/data/cups.json`; the deposit links and pickup
address are set on the admin's Settings page (a deposit link left empty there falls back to `CUPS_PAY_LINK_BIT` or
`CUPS_PAY_LINK_PAYBOX`). Orders, visits and photos are stored in the same Turso database as the
site analytics, in `cups_` tables created on first use.

## Code of Conduct

Please note that this project is released with a [Contributor Code of Conduct](CODE_OF_CONDUCT.md). By participating in this project you agree to abide by its terms.

## License

This project is under the [MIT License](LICENSE).
