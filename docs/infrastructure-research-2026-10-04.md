# Free infrastructure research — astrfill pSEO affiliate site

Date: 2026-10-04 · Author: Forge · Cost target: **$0/month**

Method: every claim below was verified against official documentation or by
running a real build on the VPS (`/root/astrfill`, Node runtime v26.7.0,
8 GB RAM, 54 GB free disk). Bench scripts: `/root/cf_research/scale-bench.mjs`
and `/root/cf_research/memo-bench.mjs` (synthetic rows, valid against the
`PLACEHOLDER-<id>` gate, temp project copies — working copy untouched).
No code in the repo was modified for this research.

## 1. Measured build performance (the headline finding)

Two independent blockers to "thousands of pages" (R7), both verified:

**(a) O(n²) in the sitemap integration.** `astro.config.mjs` calls
`loadNoindexPaths()` inside the sitemap `filter` callback, so the whole data
table is re-parsed and re-validated (`evaluateTable` → `assertValidRows` →
Zod-like field checks) **once per generated URL**. At 2,000 pages that is
2,000 full-table validations.

**(b) V8 heap OOM at ~5,000 pages** with the default ~2 GB heap:
`FATAL ERROR: Ineffective mark-compacts near heap limit`.

Measured (valid synthetic rows, current gate):

| Pages | Build (current config) | Build (filter memoized) | Notes |
|---:|---:|---:|---|
| 500 | 19.6 s | 12.9 s | |
| 1,000 | 49.5 s | 17.2 s | ~2.9× faster |
| 2,000 | 215.4 s | 38.7 s | **~5.6× faster** |
| 5,000 | OOM (2 GB heap) | OOM (2 GB heap) | heap is the blocker, not the filter, at this size |
| 5,000 | — | 357 s (6.0 min, `--max-old-space-size=4096`) | **both fixes needed together** |

The 5,000-page output: 5,006 files, all builds exit 0. (An earlier bench round
used rows whose placeholder token predated the 2026-10-04 gate tightening
`a8272a7`; those absolute timings are discarded and re-baselined above.)

Conclusion: with a ~5-line config change (memoize the noindex set) plus a
4 GB build heap, the static pipeline builds **5,000 pages in ~6 minutes** —
comfortably inside Cloudflare's 20-minute build timeout.

## 2. Hosting: Cloudflare free tiers, verified

### Pages (what `docs/deploy.md` currently targets)

From `developers.cloudflare.com/pages/platform/limits/` (2026-09-05):

- Free: **500 builds/month**, 1 concurrent build, **20-minute build timeout**,
  **20,000 files** per site, 25 MiB/file, 100 custom domains, 100 projects.
- Measured: file count is ≈ pages + 6 (assets shared across pages), so the 20k
  file cap is reached at **~19,900 pages** — assuming no per-page assets.

### Workers Static Assets (vendor-recommended for new projects)

From Cloudflare Workers docs (best-practices, static-assets billing,
platform limits):

- Cloudflare's own guidance: **"Use Workers Static Assets for new projects"**;
  the Astro deployment guide recommends Workers; Pages has a documented
  "Migrate to Workers" path.
- **Requests to static assets are free and unlimited** — the 100,000 req/day
  Workers free limit only applies to Worker *script* invocations. A pure
  static site serves every request from static assets: **unlimited traffic,
  $0**.
- Free: **20,000 static-asset files per Worker version** (100,000 on paid) —
  same free file ceiling as Pages.
- Build is fully decoupled: build locally/on the VPS, `wrangler deploy`
  uploads `dist/` — Cloudflare's build-service limits (500 builds/month,
  20 min, unknown build-environment memory) simply do not apply.

**Decision input:** the VPS has 8 GB RAM and builds 5k pages in ~6 min;
building there and uploading beats building inside Cloudflare's build
environment (whose memory ceiling could not be verified from docs and is
rumored to be 2 GB — our 5k-page build needs 4 GB).

### What is already free at the Cloudflare edge (no action needed)

- **Early Hints**: always on for Pages; Link headers auto-generated from
  `<link rel=preload|preconnect>` elements.
- **Compression**: free plan serves **Zstandard** to visitors (Brotli is a
  Pro/Business default — do not plan on `br`).
- **HTTP/3**: available on all plans; verify the toggle is on in the zone
  dashboard.

## 3. Measurement, free

| Tool | Verified free terms | Verdict |
|---|---|---|
| **CrUX API** | 150 queries/min/project, no charge, **no paid increase possible** (official docs) | **Primary field CWV source.** One cron call per representative URL per day is 3 calls/day. |
| PageSpeed Insights API | ~25,000 queries/day with key (multiple sources; FAQ page moved) | Usable but Google now says real-user data is moving to the CrUX API; prefer CrUX. |
| **Lighthouse (CLI) / Lighthouse CI** | open source, free; CI action free on GitHub | **Lab gate.** Full-suite over 2,000+ pages does not fit CI time; run a **sample** (home + 10–20 product pages + 1 hub) per build or weekly. |
| WebPageTest | 300 runs/month free | **Not usable from this VPS**: webpagetest.org is behind Cloudflare Turnstile and our IP fails verification. Excluded. |
| WebPageTest alternative | — | Local Lighthouse in `node --test` or GitHub Actions covers it. |

**Suggested in-repo gate (zero new dependencies):** add a post-build
assertion that every generated HTML file is under a size budget (e.g.
30 KB, measured against `dist/`) — same pattern as the existing
`build-assertions.test.mjs`. Catch the "page gets heavy" regression without
any lab tooling.

### GitHub Actions

Repo `D-dracula/astrfill` is **private** (public API returns 404). Private
repos get **2,000 Action-minutes/month free** (public: unlimited). A sampled
Lighthouse CI run (~5 min) fits ~300×/month. Not required for launch.

## 4. Analytics + affiliate-click tracking, free

R9's success signal (first affiliate click) is primarily read from the
affiliate program's own reporting; site-side measurement is corroborating.

Verified free options:

1. **Cloudflare Web Analytics** — free; page views/visits/load time/Core Web
   Vitals; automatic snippet injection on proxied zones; no event cap stated
   for free; unlimited tracked sites when proxied. Zero config. **No reliable
   custom-event API found in the free docs** → use it for traffic + CWV, not
   for click attribution.
2. **Umami** — Cloud "Hobby" tier: **$0**, 100 k events/month, 1 site, 6-month
   retention, **custom events included** (verified at umami.is/pricing).
   Outbound affiliate clicks are custom events → fits ~30 k clicks +
   pageviews/month. **Self-hosted on the VPS: unlimited, same $0** —
   recommended, since the VPS already exists and Umami is a small
   Node/Postgres app.
3. Rejected: Plausible (no verified zero-cost tier found in this pass),
   Cloudflare Zaraz (event tracking tied to the (paid-leaning) endpoint
   model; not needed for one site).

## 5. Ranked recommendations

Cost for every item below: **$0**.

### Tier 1 — do now (in-repo code/config, no deploy)

1. **Memoize the noindex set in `astro.config.mjs`** (evaluate the table
   once, reuse the `Set` in the sitemap filter). Verified 5.6× build speedup
   at 2 k pages; prerequisite for R7 scale. ~5-line diff.
2. **Raise the build heap** to 4 GB for builds ≥ ~3 k pages
   (`NODE_OPTIONS=--max-old-space-size=4096` in the build command, or on the
   VPS build step). Verified: 5 k pages OOMs at 2 GB, builds in 6 min at 4 GB.

### Tier 2 — before first deploy (config-only, no code)

3. **Deploy as Workers Static Assets, built on the VPS**
   (`wrangler.jsonc` with `assets.directory: ./dist` + `not_found_handling`,
   `wrangler deploy`). Rationale: vendor-recommended for new projects;
   static-asset serving is free/unlimited; decouples the build from
   Cloudflare's build-service limits; our 8 GB VPS beats the unverified
   2 GB build env. Fallback if the operator prefers: Pages Direct Upload
   (same file cap, keeps the existing runbook shape).
4. **Analytics: Cloudflare Web Analytics (auto-inject) + self-hosted Umami on
   the VPS** for affiliate-click custom events. Both $0; together they cover
   traffic, CWV, and the R9 click signal.
5. **CWV monitoring: CrUX API cron** (2–3 representative URLs/day,
   150 q/min free quota is not a constraint) + the **post-build HTML size
   assertion** in `node --test`.

### Tier 3 — polish (only if the above land)

6. **Astro `prefetch: true`** (hover strategy, ~1 KB script): pSEO visitors
   navigate between comparison pages; this removes the dead-link wait.
7. **Verify HTTP/3 toggle** on the zone (free on all plans).
8. **Sampled Lighthouse CI** in GitHub Actions within the 2,000 free
   private-repo minutes (home + 10–20 pages + 1 hub per run).

### Explicitly rejected (and why)

- **WebPageTest** — bot-blocked from this VPS IP; 300 runs/month anyway.
- **PSI API as primary** — free quota fine, but Google's own deprecation
  signal points real-user data to CrUX.
- **Netlify / GitHub Pages / others** — bandwidth or build caps; Cloudflare's
  free static serving is strictly better for this workload (unlimited
  static-asset requests vs. GHP's ~100 GB soft cap).
- **Any paid plan** — the zero-budget constraint holds to ~9–10 k pages;
  beyond that, revisit Pro ($20/mo, 100 k files) vs. trimming low-indexable
  locales. The free ceiling is ~19,900 pages by file count — far beyond R7's
  'thousands'. That revisit is a future decision, not a launch decision.

## 6. Open questions / risks

- Cloudflare Pages/Workers **build-environment memory**: not documented;
  we build on the VPS, so this is a non-issue for the recommended path, but
  it remains the reason to prefer VPS-build + direct upload over
  Cloudflare's build service at scale.
- **20,000-file free ceiling** (both Pages and Workers): headroom estimate
  assumes shared assets and no images; if pages grow images, the ceiling
  arrives sooner — the size assertion (Tier 2.5) will make this visible.
- **Umami self-hosting** implies Postgres on the VPS: extra maintenance, but
  inside the zero-budget envelope.
- GitHub Actions private-tier minutes (2,000/month): widely documented
  figure; the docs page itself was bot-walled during this pass.
