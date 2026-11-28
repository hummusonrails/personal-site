import {defineConfig} from 'astro/config';
import mdx from '@astrojs/mdx';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

import {SITE_METADATA} from "./src/consts.js";

// https://astro.build/config
export default defineConfig({
    site: SITE_METADATA.siteUrl,
    integrations: [mdx(), sitemap({filter: (page) => !page.includes('/privacy') && !/^\/(admin|agent-profile)(\/|$)/.test(new URL(page).pathname)}), react()],
    // Tailwind 4, imported in src/styles/global.css.
    vite: {plugins: [tailwindcss()]},
    output: 'server',
    compressHTML: true,
    adapter: vercel({
        maxDuration: 60,
      })
});
