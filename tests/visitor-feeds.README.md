# Visitor-journey feed regression baseline

The baseline for these tests is commit `79874e4`. It renders the homepage after
both server-side feeds settle. This suite does not certify the separate server
island migration or deployed behavior.

Use Node 22 and run from the repository root:

```
npm ci
npm run build
npm test
```

`visitor-feeds.test.ts` imports the compiled Vercel entrypoint, renders the real
homepage, and intercepts only external fetches. Rebuild after source changes;
never reuse a different checkout's build. The controlled deadline factory is
test-only: it records the actual requested durations and drives equivalent abort
signals through Vitest's fake clock. It does not pretend that native
`AbortSignal.timeout` responds to fake timers. Every test restores the globals,
deadline factory and timers. Unknown outbound fetches fail the assertions.

Cases cover success, either feed held until timeout with the other succeeding,
both timing out, separate HTTP 500/network abort for either feed, and YouTube
availability/classification timeouts across three entries. RSS deadlines are
10,000 ms each; each secondary YouTube phase requests 8,000 ms per entry.
The response content, fallback hrefs and shared navigation are checked. Real
browser destination following, themes, keyboard and iframe behavior belong to
the companion browser suite. Live playback and deployment are separate gates.
