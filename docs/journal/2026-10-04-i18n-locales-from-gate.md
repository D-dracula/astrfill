# Run journal

## 2026-10-04 — i18n.locales follows the gate instead of a comment's promise

**Goal:** Seventh audit pass, probing the R7 path (a batch qualifying a new
language) rather than reading the output. The previous run made route identity the
gate's property; this run asks what else in the repo still hardcodes batch decisions.

**Finding:** `astro.config.mjs` had `i18n.locales: ['en', 'es', 'de']` with a comment
saying "Locales are added per batch from validation results (R2/R3)". Nothing made that
true. Probe: add an indexable `fr` row at demand 1300. The build emitted a correct
`/fr/` hub, correct hreflang on `/` and on every hub, the root picker linked `/fr/`,
the description said "German, English, Spanish and French" — and `i18n.locales` still
said three. The framework was not told about a language the site served.

The damage was bounded only by luck. With `locales` hardcoded, the fr page did **not**
render at all under the assertion suite (`missing built page for qualified row
fr/notion-alternative`) — a divergence between what the data table qualifies and what
the router generates. On the committed table the two happen to agree, so nothing failed
and nothing would have.

**Change:**
- `astro.config.mjs`: `servingLocales()` derives the list from
  `rankQualified(evaluateTable(rows))`, always including `en` because Astro 7 aborts
  the build without `defaultLocale` present. The false comment is replaced by the real
  rule.
- `scripts/build-assertions.test.mjs`: new test `the Astro config serves exactly the
  locales the gate qualifies (R3/KTD4)` asserts both directions — no gate-served
  locale missing from the config, and no config locale without a qualified row.

**Falsification:** the first attempt reinjected the hardcoded list on the *committed*
table and the gate still passed 34/34 — correct behaviour, since en/es/de is exactly
the gate's set, but it proved the assertion needed the drift to bite. Second attempt
installed the real drift (hardcoded config + indexable `fr` row) and it failed with
`i18n.locales omits fr, which the gate serves`. Restored: 34/34.

**Evidence:**
```
$ npm run build
20:22:10 [build] 11 page(s) built in 3.36s
20:22:10 [build] Complete!

$ npm test
ℹ tests 21 / ℹ pass 21 / ℹ fail 0    # validate-data
ℹ tests 34 / ℹ pass 34 / ℹ fail 0    # build assertions (was 33)
  ✔ the Astro config serves exactly the locales the gate qualifies (R3/KTD4) (9.25ms)
ℹ tests  3 / ℹ pass  3 / ℹ fail 0    # build-in-isolation gates

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ i18n.locales now
[ 'de', 'en', 'es' ]        # was a literal, derived from the gate

$ falsification (hardcoded list + indexable fr row)
✖ i18n.locales omits fr, which the gate serves
ℹ tests 34 / ℹ pass 14 / ℹ fail 20
```

**Next:** Unchanged human gates — affiliate enrollment (Typeform, then ClickUp via
PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is batch
volume toward 30–50 pages, gated on real `demand_monthly` values from Google Keyword
Planner's free tier (KTD7), which needs a Google Ads account from the operator.

Fourth instance of the same pattern, and the sharpest yet: the defect was a
**comment asserting a rule the code did not implement**, in the one file that decides
what the framework is told the site is.