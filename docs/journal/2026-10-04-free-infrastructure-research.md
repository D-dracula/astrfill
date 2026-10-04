# Run journal

## 2026-10-04 — free-infrastructure research for the pSEO affiliate site

**Goal:** Research and verify free infrastructure and deployment improvements
for a zero-budget static affiliate site, with a concrete ranked
recommendation. No repo code changes; research only.

**Method:** Read Cloudflare/Google/Ummi official docs; ran real `astro build`
runs on the VPS against synthetic valid rows (bench scripts in
`/root/cf_research/` — `scale-bench.mjs`, `memo-bench.mjs`). Working copy and
`dist/` were never modified; `npm test` still green at the end.

**Findings (measured):**
- `astro.config.mjs` calls `loadNoindexPaths()` inside the sitemap `filter`,
  so the whole table is re-validated once per generated URL → O(n²).
  Memoizing it: 2,000 pages 215s → 39s (5.6×); 500 pages 20s → 13s.
- Separate blocker: V8 OOM at ~5,000 pages on the default 2 GB heap.
  With memoization + `NODE_OPTIONS=--max-old-space-size=4096`, 5,000 pages
  build in 357s (~6 min) — inside Cloudflare's 20-min build timeout.
- An early bench round (n=50–5,000) ran before the 2026-10-04 gate
  tightening (`a8272a7`, placeholder must equal `PLACEHOLDER-<id>`); its
  absolute timings were discarded and re-baselined with valid rows.

**Free tiers verified from official docs:**
- Pages free: 500 builds/mo, 20-min build, 20,000 files, 100 domains.
- Workers Static Assets: vendor-recommended for new projects; static-asset
  requests free and unlimited (the 100k req/day limit only hits Worker
  script invocations); 20,000 files free / 100,000 paid. Measured file count
  ≈ pages + 6, so the free cap is ~19,900 pages.
- Edge: Early Hints always-on on Pages; free plan serves Zstandard to
  visitors (Brotli = Pro); HTTP/3 on all plans (verify toggle).
- CrUX API: 150 q/min free, no paid increase. Lighthouse CI: open source.
  WebPageTest: 300 runs/mo but bot-blocked from this VPS IP — rejected.
- Umami Cloud Hobby: $0, 100k events/mo, 1 site, custom events included;
  self-hosting on the VPS removes all limits.
- Cloudflare Web Analytics: free, auto-inject, but no free custom-event API
  found → use it for traffic/CWV only, Umami for click attribution.
- GitHub Actions: repo is private → 2,000 min/mo free (docs page was
  bot-walled; figure is the widely documented one).

**Deliverable:** `docs/infrastructure-research-2026-10-04.md` with the full
tables and a ranked 3-tier recommendation (all $0):
1. Memoize noindex set + 4 GB build heap (in-repo, no deploy).
2. Deploy Workers Static Assets built on the VPS (Pages as fallback);
   CF Web Analytics + self-hosted Umami; CrUX cron + post-build HTML size
   assertion.
3. Prefetch, HTTP/3 verify, sampled Lighthouse CI.

**Next step:** the Tier-1 changes (memoize + heap) are the only in-repo work
implied by the research; they are not yet applied — awaiting Driss's go-ahead
before touching `astro.config.mjs`.
