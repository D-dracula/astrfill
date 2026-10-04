# Run journal

## 2026-10-04 — x-default pointed at itself on every page, voiding every hreflang cluster

**Goal:** Advance the next open unit. U1–U3 and the autonomous part of U4 are
done (see `docs/deploy.md` for the human-gated remainder), so this run hunted
for the next real defect in the shipped site rather than inventing scope.

**Finding:** `Seo.astro` hardwired `x-default` to the page's own canonical:

```astro
<link rel="alternate" hreflang="x-default" href={new URL(canonicalPath, site).href} />
```

`x-default` designates the fallback for locales with no matching alternate, so
every member of a cluster must agree on it. Here `/en/granola-alternative/`,
`/es/granola-alternativa/` and `/es/` each advertised a *different* x-default
for one content set — the shape Google rejects, which voids the hreflang signals
the whole alternates system exists to declare (R6, KTD4). The multilingual
targeting R2/R3 depends on exactly those signals.

The reason it shipped: both existing hreflang assertions checked only that
`hreflang="x-default"` was *present*, never *where it pointed*. A test that
cannot fail on the bug is worse than no test, because it reads as coverage.

**Change:**
- `src/components/Seo.astro`: new optional `xDefaultPath` prop, defaulting to
  `/`. The root language picker is the honest fallback — it is the one URL that
  genuinely links every locale.
- `scripts/build-assertions.test.mjs`: both hreflang tests now assert the
  fallback *target* (`${SITE_URL}/`), not just its presence. One states the
  cluster rule explicitly.

No call site changed: `/`, the locale hubs and the product pages all inherit the
correct default, so the fix cannot be half-applied by a future edit.

**Falsification:** reverted the component to the self-referencing canonical,
rebuilt, and ran the assertions — exactly the two hreflang tests failed, the
other 21 passed. Restored: 23/23.

**Evidence:**
```
$ npm run build
08:04:25 [build] 11 page(s) built in 2.36s
08:04:25 [build] Complete!

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0   # validate-data
ℹ tests 23 / ℹ pass 23 / ℹ fail 0   # build assertions
ℹ tests  1 / ℹ pass  1 / ℹ fail 0   # R7 scaling gate

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ falsification (x-default reverted to canonicalPath)
✖ shared pages carry hreflang alternates for each locale serving them
✖ every non-product page in the sitemap carries canonical, hreflang and JSON-LD
ℹ tests 23 / ℹ pass 21 / ℹ fail 2

$ dist/.../index.html   (before → after)
en/granola-alternative   .../en/granola-alternative/  →  .../
es/granola-alternativa   .../es/granola-alternativa/  →  .../
es/                      .../es/                       →  .../
de/notion-alternative    .../de/notion-alternative/   →  .../
```

**Next:** unchanged human gates — affiliate enrollment, Cloudflare Pages, GSC
verification, real `SITE_URL` before first deploy; runbook in `docs/deploy.md`.
Under R4 the remaining autonomous work is batch volume toward 30–50 pages, gated
on real `demand_monthly` values from Google Keyword Planner's free tier
(KTD7): free suggestion endpoints confirm a query exists but publish no monthly
volume, so admitting rows on that evidence alone would mean inventing numbers.