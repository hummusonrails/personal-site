import {defineConfig} from 'astro/config';
import {readFile, writeFile} from 'node:fs/promises';
import mdx from '@astrojs/mdx';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

import {SITE_METADATA} from "./src/consts.js";
import {PROFILE_FILES, PROFILE_HOSTS} from "./src/data/profile.ts";
import {articleMarkup} from "./src/lib/article-markup.mjs";

// Read the same published URLs and dates that readers get. Syndicated copies
// stay in the writing archive, while the sitemap lists canonical pages only.
const posts = new Map();
const postIndex = {
    name: 'sitemap-articles',
    hooks: {
        async 'astro:build:done'({dir}) {
            const index = await readFile(new URL('api/posts.json', dir), 'utf8');
            for (const post of JSON.parse(index)) posts.set(post.url, post);
        },
    },
};

// Vercel answers with a static file before the site's code runs. On the
// profile's hosts every path but the profile's own files goes to the code,
// which serves the profile and sends anything else to it. The old .org address
// goes to the same page on the site's own address.
const hostRoutes = {
    name: 'host-routes',
    hooks: {
        async 'astro:build:done'() {
            const file = new URL('./.vercel/output/config.json', import.meta.url);
            const config = JSON.parse(await readFile(file, 'utf8'));
            const files = config.routes.findIndex((route) => route.handle === 'filesystem');
            const dest = config.routes.find((route) => route.src === '^/$')?.dest;
            if (files < 0 || !dest) throw new Error('The Vercel routes have no place for the profile hosts.');
            config.routes.splice(files, 0, ...[...PROFILE_HOSTS].map((host) => ({
                src: `^/(?!${PROFILE_FILES}).*$`,
                has: [{type: 'host', value: {eq: host}}],
                dest,
            })));
            config.routes.unshift({
                src: '^/(.*)$',
                has: [{type: 'host', value: {eq: 'www.bengreenberg.org'}}],
                headers: {Location: `${SITE_METADATA.siteUrl}/$1`},
                status: 308,
            });
            await writeFile(file, JSON.stringify(config, null, '\t'));
        },
    },
};

export default defineConfig({
    site: SITE_METADATA.siteUrl,
    trailingSlash: 'never',
    redirects: {
        '/writings': '/blog',
        '/contact': '/about',
        '/contact-us': '/about',
        '/speaking': '/talks',
    },
    markdown: {shikiConfig: {theme: 'github-dark-high-contrast'}},
    integrations: [articleMarkup, mdx(), postIndex, sitemap({
        filter: (page) => !/^\/(?:privacy|admin|api|agent-profile|search|404|previews)(?:\/|$)/.test(new URL(page).pathname),
        serialize(item) {
            const post = posts.get(item.url);
            if (!post) return item;
            if (post.canonical === item.url) return {...item, lastmod: post.modified ?? post.date};
        },
        // These pages are rendered on request, so they are listed by hand.
        customPages: ['/invite', '/cups', '/cups/order'].map((path) => SITE_METADATA.siteUrl + path),
    }), react(), hostRoutes],
    // Tailwind 4, imported in src/styles/global.css.
    vite: {
        plugins: [tailwindcss()],
        // Preserve the workers’ import.meta.url references to their adjacent Wasm files.
        optimizeDeps: {exclude: ['node-seal', '@jitl/quickjs-wasmfile-release-sync']},
        worker: {format: 'es'},
    },
    output: 'server',
    compressHTML: true,
    adapter: vercel({
        maxDuration: 60,
      })
});
