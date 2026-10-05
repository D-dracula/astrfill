# A page cited another market's search volume as its own evidence

**Goal:** Audit the state the committed data table cannot express and fix what
turns up. U4's executable scope — affiliate enrollment, Cloudflare Pages,
GSC, VPS — needs operator accounts and is recorded as a runbook in
`docs/deploy.md`, so this run took the next pending unit in the same pattern as
the previous six: find a defect that lives in a state no committed row holds.

**Defect:** `demand_monthly` is measured per locale (KTD7) and every page
renders its row's `demand_source` beside that number as the site's evidentiary
sentence. Nothing checked the source was about the page's own language. Probe —
the copy-paste that adds a row: take a working `en` row, translate it into
Spanish, the source string comes along untouched.

```
$ python3 - <<'EOF'   # in an isolated copy of the project
... es-cursor-alternativa.demand_source =
    'Google Keyword Planner, free tier, worldwide, en, fetched 2026-10-03'
EOF
$ node scripts/validate-data.mjs
qualified: 7
indexable: 4
  ... 45  noindex  es/cursor-alternativa      # exit 0
$ npm run build
06:08:02 [build] 11 page(s) built in 8.80s
$ grep "Fuente:" dist/es/cursor-alternativa/index.html
"búsquedas al mes para esta consulta. Fuente: Google Keyword Planner, free
 tier, worldwide, en, fetched 2026-10-03."
```

A Spanish reader was told 45 monthly searches, measured in `en`, on a page
whose entire premise is that its numbers are verified (R1). The existing
assertion `every page states its own recorded demand source` passed on that
build: a copied source echoes itself perfectly, which is exactly what the
assertment asked for.

**Fix:** `demandSourceLocales(source, servedLocales)` in
`scripts/validate-data.mjs` extracts the one predicate — which served locales a
source string names — and `assertValidRows` refuses the contradiction, naming
both locales. The vocabulary comes from the table itself, so two-letter English
words in prose (`de`, `es`) and locales the site does not serve cannot trigger
it. The dist-level assertion imports the same predicate and re-checks the
rendered HTML, so weakening the row-level gate alone cannot resurrect the page.

The build assertion's echo check is unchanged and still necessary: it is the
half that catches a source the page does not render at all.

**Falsified in the state where the assertion can fail.** Removing only the new
`assertValidRows` check and re-running the isolated-build test:

```
✖ a page cannot cite another served locale's demand source (R1/KTD7) (8212ms)
ℹ pass 0 / ℹ fail 1
```

with the probe build exiting 0 — the state the defect shipped in.

**Two pre-existing fixtures were themselves defective.** `language qualification
is per locale across rows (R2)` and `two rows producing the same route fail
validation (R4/AE1)` each built a non-English row on the shared fixture's `en`
source. The new check caught them; both now carry a source for their own locale.
Not a false positive — the fixtures were making the same claim the gate now
refuses.

**Evidence — gates after the fix**

```
$ npm run build
06:13:09 [build] 11 page(s) built in 2.68s
$ npm test
ℹ tests 27 / ℹ pass 27 / ℹ fail 0     # validate-data
ℹ tests 36 / ℹ pass 36 / ℹ fail 0     # build assertions
ℹ tests  7 / ℹ pass  7 / ℹ fail 0     # scaling + isolated builds
```

**Next:** U4 step 1 remains the blocking item and needs the operator: submit the
Typeform application (self-serve, no traffic floor per `docs/deploy.md`), then
replace the `PLACEHOLDER-*` tokens for the top-ranked rows. Until a row is
`approved` with a live URL, the CTA stays inert by design. Continue auditing
states the committed table cannot express.
