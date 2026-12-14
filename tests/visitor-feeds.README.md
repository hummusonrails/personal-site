# Visitor-journey feed regression tests

The homepage renders its shell without waiting on either feed. The YouTube and
newsletter sections are server islands: the shell links to one
`/_server-islands/...` path per feed, and each island fetches and renders its
own feed. This suite does not certify deployed behavior or cross-deployment
compatibility; `server-islands.acceptance.mjs` and `server-islands.skew.mjs`
cover cache policy, encryption keys and build skew.

Use Node 22 and run from the repository root:

```
npm ci
npm run build
npm test
```

`visitor-feeds.test.ts` imports the compiled Vercel entrypoint and intercepts
only external fetches. Each case renders the real homepage shell, asserts that
no feed request starts during the shell render, reads both island paths from
the shell and fetches them concurrently. Rebuild after source changes; never
reuse a different checkout's build. The controlled deadline factory is
test-only: it records the actual requested durations and drives equivalent abort
signals through Vitest's fake clock. It does not pretend that native
`AbortSignal.timeout` responds to fake timers. Every test restores the globals,
deadline factory and timers. Unknown outbound fetches fail the assertions.

The homepage includes three featured videos and six Shorts in its first HTML
response. The tests check the actual links and local thumbnails in both the
shell and the response rendered during an upstream outage. The live island
still replaces the selection when the feed works. To refresh the offline
selection, update `src/data/youtube.ts` and the matching 480 × 360
`public/static/images/youtube/<id>.jpg` files together. The production build
creates the AVIF versions.

`youtube.test.ts` also exercises mixed video and Shorts links, unavailable
videos, and temporary rate limits. `public-site.test.ts` checks generated
articles, Markdown responses, metadata, local links and sitemap entries.

Cases cover success, either feed held until timeout with the other succeeding,
both timing out, separate HTTP 500/network abort for either feed, and YouTube
availability/classification timeouts across three entries. RSS deadlines are
10,000 ms each; each secondary YouTube phase requests 8,000 ms per entry.
Every request must carry its own deadline signal. When one feed is held, the
healthy island's rendered response must complete before the held one does and
before the deadline. Each feed's content and subscribe link are checked in its
own island response, the subscribe links are checked separately in the shell
fallbacks, and the shell's shared navigation is checked. Real browser destination
following, themes, keyboard and iframe behavior belong to the companion browser
suite. Live playback and deployment are separate gates.
