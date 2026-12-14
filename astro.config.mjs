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
    integrations: [mdx(), sitemap({
        filter: (page) => !page.includes('/privacy') && !/\/admin(\/|$)/.test(new URL(page).pathname)
            && !/^\/agent-profile(\/|$)/.test(new URL(page).pathname),
        // The cup shop is rendered on request, so its pages are listed by hand.
        customPages: [`${SITE_METADATA.siteUrl}/cups`, `${SITE_METADATA.siteUrl}/cups/order`],
    }), react()],
    // Tailwind 4, imported in src/styles/global.css.
    vite: {plugins: [tailwindcss()]},
    output: 'server',
    compressHTML: true,
    adapter: vercel({
        maxDuration: 60,
      })
});
