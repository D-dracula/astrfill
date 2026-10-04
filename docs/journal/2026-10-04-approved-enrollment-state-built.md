# Run journal

## 2026-10-04 — the approved-enrollment state had never been built

**Goal:** Fifth audit pass. The previous run fixed the affiliate CTA rendering a
sponsored link to a 404 placeholder, replacing it with an inert element while
enrollment is pending. That fix was only ever exercised in the pending state.

**Finding:** Every committed row is `affiliate_enrollment: 'pending'`, so the *other*
branch of the template — the one that renders the live CTA and the `Offer` node — had
never been built by a test or by a normal `npm run build`. U4 step 1 is exactly the
edit that flips rows to `approved` with a real tracking URL, and it is the operator's
next action. A bug in that branch would ship unproven on the only page state that
earns money: R8 monetizes through affiliate links alone and R9's success criterion is
the first click. The committed tests could not catch it either — they iterate the
committed table, which contains no approved row.

**Change:** `scripts/scaling-spot-check.test.mjs` gained a second test that builds the
approved state in an isolated project copy (the same temp-dir harness the R7 gate
already used, now factored into `isolatedProject()`), sets one row to `approved` with a
real URL, and asserts what must change: the CTA becomes an `<a rel="sponsored nofollow">`
pointing at exactly that URL, `data-cta-state` and the pending notice disappear, the
JSON-LD gains an `Offer` whose `url` and `availability` are correct, the affiliate
disclosure survives enrollment (Kinsta's literal criterion), the placeholder token is
absent, and an un-enrolled row in another locale is unaffected — enrollment is per row
and approving one must not promote another.

**Falsification:** forced `affiliateLive = false` in the template — the pre-fix
behaviour persisting after enrollment — and the new test failed with `approved row does
not render the CTA as a sponsored link` while the R7 gate still passed. Restored: 2/2.

One assertion in this test was itself wrong on first write: it matched the English
literal `"Enrollment pending"` against a **Spanish** page, which would have failed for
the wrong reason and, had it passed, asserted nothing. It now checks
`resolve('es').enrollmentPending` — the same table the page renders from.

**Evidence:**
```
$ npm run build
16:16:11 [build] 11 page(s) built in 3.04s
16:16:11 [build] Complete!

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0    # validate-data
ℹ tests 32 / ℹ pass 32 / ℹ fail 0    # build assertions
ℹ tests  2 / ℹ pass  2 / ℹ fail 0    # scaling gates (was 1)
  ✔ adding a qualified row yields a new URL with no template edits (R7) (15234ms)
  ✔ approved enrollment turns the CTA into a live sponsored link (R8/U4 step 1) (10269ms)

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ falsification (affiliateLive forced false)
✖ approved enrollment turns the CTA into a live sponsored link (R8/U4 step 1)
  AssertionError: approved row does not render the CTA as a sponsored link
ℹ pass 1 / ℹ fail 1
```

**Next:** Unchanged human gates — affiliate enrollment (Typeform first, then ClickUp
via PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. That enrollment edit is now covered by a gate
rather than by hope. Under R4 the remaining autonomous work is batch volume toward
30–50 pages, gated on real `demand_monthly` values from Google Keyword Planner's free
tier (KTD7), which requires a Google Ads account from the operator.