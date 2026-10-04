# Run journal

## 2026-10-04 — hub-less locales no longer link a hub that does not exist

**Goal:** Sixth audit pass. The previous run stopped the link graph from advertising
noindex pages and, in doing so, made a locale hub conditional — a locale whose
qualified rows are all below INDEX_MIN now emits no hub route. That introduced a state
the repo had never built.

**Finding:** Reproduced it by adding a `fr` row at demand 45 (qualified, below
INDEX_MIN): the page built correctly and carried **two links to `/fr/`, which no build
produced** — the breadcrumb crumb and the "All français comparisons" link. Two 404s on
our own domain, from a page the sitemap never lists.

Nothing caught it because the committed table has no hub-less locale: `de` has one row
at demand 2100, so `/de/` exists and every link resolves. The existing "every internal
hub and sibling link resolves" test walks real hrefs, and on the committed data they
all resolve — the defect only exists in a configuration the repo had never built, the
same blind spot as the approved-enrollment state two runs ago.

**Change:**
- `src/pages/[locale]/[...slug].astro`: `hasHub` is passed through `getStaticPaths`;
  when false, `hubPath` is `/` and the two labels become `ui.home` /
  `ui.allLanguages` instead of a locale name pointing nowhere.
- `scripts/build-assertions.test.mjs`: the R6 wiring test now expects the root link for
  a hub-less locale; `every locale hub route is emitted` became `a hub route is emitted
  exactly for the locales with indexable rows` (asserting the absence too, which the
  old test could not express). Three other assertions were drawing their locale list
  from `qualifiedRows` and reading `/{locale}/` unconditionally — they threw on a null
  path under the probe and are now scoped to `indexableRows`.
- `scripts/scaling-spot-check.test.mjs`: a third test builds the hub-less state for
  real (every `de` row pushed below INDEX_MIN) and asserts no `/de/` route or sitemap
  entry, that the `de` pages still exist and stay noindex, that they link `/` and not
  `/de/`, that every internal href on them resolves, and that `/en/` keeps its hub and
  its pages keep their hub link.

**Falsification:** forced `hasHub = true` back — the pre-fix behaviour — and the new
test failed while the other two passed. Under the committed table the R6 test failed
the same way on the `fr` probe. Restored: 3/3, 33/33.

**Evidence:**
```
$ npm run build
18:25:06 [build] 11 page(s) built in 5.87s
18:25:06 [build] Complete!

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0    # validate-data
ℹ tests 33 / ℹ pass 33 / ℹ fail 0    # build assertions
ℹ tests  3 / ℹ pass  3 / ℹ fail 0    # build-in-isolation gates (was 2)
  ✔ a hub-less locale builds its pages without linking the missing hub (11172ms)
  ✔ approved enrollment turns the CTA into a live sponsored link (R8/U4 step 1) (9711ms)

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ probe (fr row at demand 45)
dist/fr/notion-alternative/index.html  before: href="/fr/" ×2 → no /fr/ page built
                                        after:  href="/" only
```

**Next:** Unchanged human gates — affiliate enrollment (Typeform, then ClickUp via
PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is batch
volume toward 30–50 pages, gated on real `demand_monthly` values from Google Keyword
Planner's free tier (KTD7), which needs a Google Ads account from the operator.

Pattern worth carrying forward: twice now the defect lived in a *state* rather than in
the code path the committed table exercises. The isolated-build harness is the only
thing that reaches them.