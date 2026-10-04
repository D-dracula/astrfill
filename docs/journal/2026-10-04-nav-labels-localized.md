# Run journal

## 2026-10-04 — nav landmarks localized; screen-reader labels were still English

**Goal:** Follow up on the chrome-localization run. That run moved every visible
string into `src/i18n/ui.mjs` and asserted the pages render their own locale's copy.
It inspected rendered *text*, so anything a sighted check cannot see was out of scope
by construction.

**Finding:** `aria-label` was never part of the chrome table.
`Breadcrumb.astro` rendered `<nav aria-label="Breadcrumb">` and `RelatedLinks.astro`
rendered `<nav aria-label="Related pages">` unconditionally, so every `lang="de"` and
`lang="es"` page announced English to a screen reader while its visible text was
fully translated. Also found: `src/i18n/ui.mjs` carried its 20-line file header twice
overlapping, and `RelatedLinks.astro` referenced `src/i18n/ui.ts`, a path that does not
exist.

**Change:**
- `src/i18n/ui.mjs`: three new keys per locale (`breadcrumbLabel`,
  `relatedPagesLabel`, `languagesLabel` — the last dropped again before commit, since
  `/` is the x-default English language picker and would never read it). Duplicated
  header collapsed; the stale `ui.ts` reference corrected to `ui.mjs`.
- `Breadcrumb.astro` / `RelatedLinks.astro`: take an optional `label` prop defaulting
  to the English string, so no call site can silently regress.
- `[locale]/[...slug].astro`: passes `ui.breadcrumbLabel` and `ui.relatedPagesLabel`
  to both, including the hub branch's inline nav.
- `scripts/build-assertions.test.mjs`: the R6 wiring test's two hardcoded
  `aria-label="Breadcrumb"` / `"Related pages"` matches were rewritten against
  `resolve(row.locale)` — they were asserting English on German pages. New test
  `every nav landmark is labelled in the page language (KD5)` scans every built page
  for English labels, exempting only pages actually served in English (`/` and `/en/…`),
  plus a positive check that each localized label reaches the page.

**Falsification:** reverted both components to their hardcoded English labels and
rebuilt — exactly two tests failed (the R6 wiring test and the new one), the other 21
passed. Restored: 23/23.

**Evidence:**
```
$ npm run build
06:22:22 [build] 11 page(s) built in 2.71s
06:22:22 [build] Complete!

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0    # validate-data
✔ every nav landmark is labelled in the page language (KD5) (16.16ms)
ℹ tests 23 / ℹ pass 23 / ℹ fail 0    # build assertions (was 22)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0      # scaling gate

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ falsification (components reverted to hardcoded English labels)
✖ every page route carries the full R6 wiring (4.75ms)
✖ every nav landmark is labelled in the page language (KD5) (7.13ms)
ℹ tests 23 / ℹ pass 21 / ℹ fail 2

$ dist/de/notion-alternative/index.html aria-labels
aria-label="Brotkrümelnavigation"      # was "Breadcrumb"
aria-label="Verwandte Seiten"          # was "Related pages"
```

**Next:** Unchanged human gates — affiliate enrollment, Cloudflare Pages, GSC
verification, real `SITE_URL` before first deploy; runbook in `docs/deploy.md`. Under
R4 the remaining autonomous work is batch volume toward 30–50 pages, gated on real
`demand_monthly` values from Google Keyword Planner's free tier (KTD7): free suggestion
endpoints confirm a query exists but publish no monthly volume, so admitting rows on
that evidence alone would mean inventing numbers.