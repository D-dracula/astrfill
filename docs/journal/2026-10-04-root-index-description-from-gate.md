# Run journal

## 2026-10-04 — root index meta description derived from the gate

**Goal:** Follow up on the root-index fix. The previous run made `/` derive its
language list from the validation gate so a new batch locale appears with no template
edit, and claimed R7 for the page. One string on that page was still hardcoded.

**Finding:** `src/pages/index.astro` rendered "Independent comparisons ... in English,
Spanish and German" as a literal in both `BaseLayout` and `Seo`. Adding a fourth
qualifying language would have listed it in the navigation and the hreflang alternates
while omitting it from the snippet — the exact drift the rest of the page was just
changed to prevent. No assertion covered it: the root test checks links and the page
count, and `Intl.DisplayNames` was not involved anywhere.

**Change:**
- `src/pages/index.astro`: the description is now built from the gate's serving
  locales via `Intl.DisplayNames`, joined with an Oxford-style list, with a
  no-locale fallback. Title is hoisted to one constant so layout and SEO cannot drift.
- `scripts/build-assertions.test.mjs`: new assertion `the root index description names
  every serving language (R3/R7)` — the description must name each locale the gate
  serves, using the same `Intl.DisplayNames` derivation.

**Falsification:** injected a stale description with German removed, rebuilt, and the
new assertion failed on exactly that row while the other 18 passed; restored, 19/19.

**Evidence:**
```
$ npm run build
04:09:15 [build] 11 page(s) built in 2.70s
04:09:15 [build] Complete!

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0    # validate-data
✔ the root index description names every serving language (R3/R7) (11.19ms)
ℹ tests 19 / ℹ pass 19 / ℹ fail 0    # build assertions (was 18)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0      # scaling gate

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ falsification (German dropped from the description, rebuilt)
✖ the root index description names every serving language (R3/R7) (13.89ms)
ℹ tests 19 / ℹ pass 18 / ℹ fail 1

$ dist/index.html description (restored)
Independent comparisons of SaaS tools and their alternatives, in German, English and
Spanish. Every page is published only where search demand is verified.
```

**Next:** Unchanged human gates — affiliate enrollment submission, Cloudflare Pages,
GSC verification, real `SITE_URL` before first deploy; runbook in `docs/deploy.md`.
Under R4 the remaining autonomous work is batch volume toward 30–50 pages, which
requires real `demand_monthly` per new row from Google Keyword Planner's free tier
(KTD7); free suggestion endpoints confirm a query exists but publish no monthly
volume, so new rows cannot be admitted on that evidence without inventing numbers.