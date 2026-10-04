# Run journal

## 2026-10-04 — the deploy runbook's own preview command could never pass

**Goal:** The next autonomous unit. U1–U4 are built and every remaining deploy
step is human-gated, so this run applied the two in-repo items the
infrastructure research named but left unapplied (Tier 1.2 build heap, Tier 2.5
post-build weight assertion). Applying the first one required running the
documented preview path — and that path failed 5 assertions on a correctly
built site, which turned out to be a shipped defect of its own.

**Defect: the assertions checked `dist/` against an origin they never built
with.** `scripts/build-assertions.test.mjs` imported `SITE_URL` from
`astro.config.mjs`, which resolves `process.env.SITE_URL` *inside whichever
process imports it*. `docs/deploy.md` documents the preview command as:

```bash
SITE_URL=https://your-domain npm run build && npm run test:build
```

That scoping sets the variable for the **build** process only. The assertion
process sees it unset, falls back to `https://example.com`, and compares a
correctly built `dist/` against a domain the build never used:

```
$ SITE_URL=https://astrfill.pages.dev npm run build && npm run test:build
✖ indexable rows are in the sitemap and carry no noindex meta
  AssertionError: /en/slack-alternative/ missing from sitemap
✖ shared pages carry hreflang alternates for each locale serving them
  AssertionError: en/slack-alternative points x-default at itself
✖ robots.txt references the sitemap index
  AssertionError: did not match /Sitemap: https:\/\/example\.com\/sitemap-index\.xml/
✖ every sitemap-listed URL returns a file in dist/
  AssertionError: sitemap lists https://astrfill.pages.dev/ but dist/ has no file for it
✖ every non-product page in the sitemap carries canonical, hreflang and JSON-LD
  AssertionError: / is a navigational page and must be in the sitemap
ℹ tests 28 / ℹ pass 23 / ℹ fail 5
```

`dist/robots.txt` in that same run read `Sitemap: https://astrfill.pages.dev/
sitemap-index.xml` and every sitemap `<loc>` carried the real origin — the
build was right and the assertions were wrong. Not caused by this run's changes:
confirmed by stashing them and re-running on `HEAD`, which fails the same 5.

Why it matters beyond an operator annoyance: the origin was deliberately
single-sourced so that a missed `https://example.com` placeholder could not
ship (U4/KTD6). A gate that fails on correct output trains the operator to
ignore it, and the placeholder-leak test it was protecting lives in the same
file. The runbook's only local pre-deploy verification was unusable.

**Change:**
- `scripts/build-assertions.test.mjs`: the origin the assertions check against
  is now read back **out of `dist/robots.txt`** — the build output is the
  artifact under test, so it is also the authority on what it was built with.
  The config constant is still imported, for one new test asserting the two
  agree whenever `SITE_URL` is exported to the assertion process too, so this
  cannot decay into a gate that accepts any origin.
- New test: `no generated page exceeds the HTML weight budget (R7)` — 30 KB per
  generated HTML file (largest page today ~11 KB), so it is a ceiling against a
  silent size regression, not a target. No prior assertion noticed weight: a
  page could keep its JSON-LD, breadcrumb, hreflang set and CTA and still
  double in size with every gate green.
- `package.json`: `build` runs with `NODE_OPTIONS=--max-old-space-size=4096`.
  Measured on this VPS: a ~5,000-page build dies with `FATAL ERROR: Ineffective
  mark-compacts near heap limit` on the default ~2 GB heap and finishes in ~6 min
  at 4 GB (with the noindex set memoized in `astro.config.mjs`). Kept in the
  script rather than in `.env` so the local gate, the VPS build and the
  Cloudflare build get the same heap.
- `docs/deploy.md`: §2 now explains that the scoped one-shot form is correct and
  why the assertions do not re-read `SITE_URL`; new §7 (build heap) and §8
  (weight budget).

**Falsification:** budget lowered to 1000 B — only the weight test fails, and it
names real pages:

```
✖ no generated page exceeds the HTML weight budget (R7)
  AssertionError: page(s) over the 1000 B HTML budget (total HTML 79603 B across 11 pages):
  de/index.html: 2548 B, de/notion-alternative/index.html: 11154 B, …
```

Origin gate falsified by asserting a `dist/` built for `astrfill.pages.dev`
while `SITE_URL=https://wrong.example` — exactly one failure:

```
✖ the origin read back from dist/ is the one the build was configured with
  AssertionError: dist/ was built with origin https://astrfill.pages.dev but
  SITE_URL=https://wrong.example — rebuild before asserting
ℹ tests 29 / ℹ pass 28 / ℹ fail 1
```

**Evidence:**

```
$ npm run check
Result (15 files): - 0 errors / - 0 warnings / - 0 hints

$ npm run build
12:08:47 [build] 11 page(s) built in 2.38s
12:08:47 [build] Complete!

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0     # validate-data (unchanged)
✔ no generated page exceeds the HTML weight budget (R7)
ℹ tests 29 / ℹ pass 29 / ℹ fail 0     # build assertions (was 27)
ℹ tests 1  / ℹ pass 1  / ℹ fail 0     # R7 scaling gate

# the three origin variants, all green
$ SITE_URL=https://astrfill.pages.dev npm run build && npm run test:build   → 29/29 (was 23/29)
$ export SITE_URL=…;  npm run build && npm run test:build                  → 29/29
$ npm run build && npm run test:build                                     → 29/29

$ NODE_OPTIONS=--max-old-space-size=4096 node -e 'console.log(…)'
heap MB = 4192
$ find dist -name '*.html' -printf '%s %p\n' | sort -rn | head -1
11154 dist/de/notion-alternative/index.html      # vs 30720 B budget
```

**Next:** Still human-gated and unchanged — affiliate enrollment submission
(operator account and payout details), Cloudflare Pages connection, GSC
verification, and setting the real `SITE_URL` before the first deploy.
`docs/deploy.md` carries the runbook. The remaining autonomous work under R4 is
volume toward the 30–50-page first batch, gated on real `demand_monthly` values
per new row from Google Keyword Planner's free tier (KTD7).