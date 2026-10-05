# The front door denied a monetization every page admitted (R8)

**Unit:** U3 hardening / U4 step 1 readiness — a state defect in the SEO wiring.

## Finding

Three surfaces make the site's one commercial claim, and each computed it from
its own row set:

| Surface | Set it filtered |
|---|---|
| `/` (root index) | `indexable` rows |
| `/{locale}/` hubs | `qualified` rows |
| build assertions | `qualified` rows, inline |

Those sets differ whenever an enrolled row sits between PAGE_MIN (10) and
INDEX_MIN (100): it produces a real page with a real affiliate link, but it is
`noindex`. The committed table cannot express that state — every row is
`pending`, so the site carries no affiliate link and both answers are `false`.
Reading the table proves nothing about it, which is the seventh consecutive
instance of this repo's recurring pattern.

## Evidence

Probe: the only approved row set to a demand-60 page (`en-raycast-alternative`,
qualified, not indexable).

```
raycast qualified: true | indexable: false
site carries live link over QUALIFIED  : true
site carries live link over INDEXABLE : false
--- rendered ---
root index claims affiliate links : false
/en/ hub discloses (localized) : true
/es/ hub discloses (localized) : true
/de/ hub discloses (localized) : true
noindex page carries sponsored link : true
noindex page discloses              : true
```

So `/` told a visitor the site earns nothing from any link while every page it
links to said otherwise — the site's single commercial fact, contradicted by
the front door. R8 is a statement about the site; KTD8's indexable tier is a
crawl-budget decision and was never the right question to ask about
monetization. The hub answer is the correct one.

## Change

- `scripts/validate-data.mjs`: new exported `siteCarriesAffiliateLink(evaluated)`
  over the **qualified** set — the single definition, alongside the existing
  shared `isLiveAffiliateUrl`, so the three surfaces cannot drift apart again.
- `src/pages/index.astro`: `indexable.some(...)` → `siteCarriesAffiliateLink(qualified)`.
- `src/pages/[locale]/[...slug].astro`: same predicate via the gate.
- `scripts/build-assertions.test.mjs`: the hub/root assertion now uses the
  shared predicate and asserts it agrees with a per-row scan, so a future
  divergent copy is caught rather than becoming the new normal.
- `scripts/scaling-spot-check.test.mjs`: isolated build reproducing the state.
- `scripts/validate-data.test.mjs`: unit test covering noindex-but-enrolled,
  pending, below-PAGE_MIN, and R2-deferred rows.

## Falsification

The new gate was run against the *old* root-index logic before accepting the fix:

```
$ node --test --test-name-pattern "root index and the hubs agree" scripts/scaling-spot-check.test.mjs
ℹ pass 0
ℹ fail 1
  AssertionError: the root index denies an affiliate link the site demonstrably carries
```

## Verification

```
$ npm run build
02:07:58 [build] 11 page(s) built in 3.60s
02:07:58 [build] Complete!

$ npm test
✔ siteCarriesAffiliateLink asks about pages, not about indexing (R8/KTD8)
ℹ tests 25 / ℹ pass 25 / ℹ fail 0   # validate-data (was 24)
ℹ tests 36 / ℹ pass 36 / ℹ fail 0   # build assertions
✔ the root index and the hubs agree on whether the site monetizes (R8)
ℹ tests 6 / ℹ pass 6 / ℹ fail 0     # isolated-build gates (was 5)

$ npm run check
- 0 errors / - 0 warnings / - 0 hints
```

## Next

Unchanged human gates — affiliate enrollment (Typeform first, then ClickUp via
PartnerStack; `de` has Awin's German publisher programme as evidenced open
signup), Cloudflare Pages, GSC verification, a real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. This run makes the site coherent in the
state U4 step 1 will actually produce, where the first enrolled row is a
high-demand indexable page — and stays coherent in the state where an operator
enrolls a thinner page first, which the next enrollment might well be. Under R4
the remaining autonomous work is batch volume toward 30–50 pages, gated on real
`demand_monthly` values from Google Keyword Planner's free tier (KTD7), which
needs a Google Ads account from the operator.

Pattern worth carrying forward, now seven for seven: every defect this audit
found lived in a *state* rather than in the path the committed table exercises.
Probing a *copy* of the data with one field changed reaches them; reading the
table does not. And when two surfaces answer the same question, the fix is to
extract the predicate once rather than to fix one of the two copies.
