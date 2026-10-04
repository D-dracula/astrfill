# Run journal

## 2026-10-04 — noindex pages removed from hreflang clusters

**Goal:** Follow up on the x-default fix. That run made the cluster fallback
consistent but treated the cluster membership itself as correct. It was not.

**Finding:** Two opposing halves of the same rule were both wrong. `getStaticPaths()`
built alternates from every qualified row sharing a `tool_slug`, so
`/en/granola-alternative/` (demand 5400, indexable) named
`/es/granola-alternativa/` (demand 40, noindex) as its Spanish alternate. And
`Seo.astro` emitted every `hreflang` tag unconditionally, so the noindex Spanish page
pointed back at the English one. A page was therefore asking Google to treat two URLs
as language variants of each other while simultaneously asking Google not to index one
of them — and Google ignores hreflang on excluded URLs, so the annotation could cost
the indexable page its own signals. Three of the seven qualified pages are noindex, so
this affected most of the batch.

**Change:**
- `src/pages/[locale]/[...slug].astro`: an alternate may only be an **indexable** row.
- `src/components/Seo.astro`: alternates and `x-default` are emitted only when
  `indexable`. A noindex page now ships canonical and nothing else hreflang-shaped.
- `scripts/build-assertions.test.mjs`: extracted `clustersByTool()`, and the existing
  shared-pages test now draws its clusters from `indexableRows` rather than all
  qualified rows — it was asserting the very membership that was wrong. New test
  `noindex pages are excluded from every hreflang cluster` covers both halves: a
  noindex page must carry no `hreflang` tag, and no indexable page may name a noindex
  URL as an alternate.

**Falsification:** two separate injections, each failing the new test and nothing else.
(1) forced `Seo.astro` to emit hreflang for noindex pages →
`/en/raycast-alternative/ is noindex but still advertises hreflang`;
(2) reverted only the alternates filter, leaving noindex pages silent →
`/en/granola-alternative/ names the noindex /es/granola-alternativa/ as an alternate`.
Restored after each: 24/24.

**Evidence:**
```
$ npm run build
08:09:32 [build] 11 page(s) built in 2.25s
08:09:32 [build] Complete!

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0    # validate-data
✔ shared pages carry hreflang alternates for each locale serving them (6.70ms)
✔ noindex pages are excluded from every hreflang cluster (8.37ms)
ℹ tests 24 / ℹ pass 24 / ℹ fail 0    # build assertions (was 23)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0      # scaling gate

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ before → after
/en/granola-alternative/  hreflang="en" self, hreflang="es" → /es/granola-alternativa/
                        → hreflang="en" self only (the Spanish page is noindex)
/es/granola-alternativa/  hreflang="en" + "es" + "x-default"  → no hreflang at all
/en/raycast-alternative/  hreflang="en" + "x-default"        → no hreflang at all
```

**Next:** Unchanged human gates — affiliate enrollment, Cloudflare Pages, GSC
verification, real `SITE_URL` before first deploy; runbook in `docs/deploy.md`. Under
R4 the remaining autonomous work is batch volume toward 30–50 pages, gated on real
`demand_monthly` values from Google Keyword Planner's free tier (KTD7).