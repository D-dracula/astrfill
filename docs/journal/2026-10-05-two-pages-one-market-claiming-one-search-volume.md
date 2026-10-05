# Two pages in one market claiming one search volume

**Date:** 2026-10-05
**Requirements:** R1, KTD7 (each `[tool × need]` template's demand is its own Keyword Planner query, measured in the row's own locale)

## What shipped

The two preceding gates on the demand sentence check its *source*: one that
names another served locale is refused, one that names no served locale is
refused. Neither could see the *number*. `assertValidRows` now refuses two rows
in one locale carrying the same `demand_monthly`.

KTD7 sources each figure from its own query per `[tool × need]` template, so an
exact repeat inside a locale is a copied cell, not a coincidence. Cross-locale
repeats stay legal — two different queries in two different markets can
genuinely measure the same volume.

The gate landed first without a test and immediately caught a defect in the
test fixtures: `rejectedRow` spread the shared `baseRow`, so both `de` refusal
rows inherited `demand_monthly: 100`. Those fixtures were themselves citing a
figure no query produced. `rejectedRow` now threads a `demand` argument, and the
same-locale `de-b` row in the partial-deferral fixture carries its own.

## Evidence

Falsified against the previous logic before accepting the gate — stashing only
`scripts/validate-data.mjs` makes the new test the only failure, so the test
tests the gate:

```
$ git stash push scripts/validate-data.mjs && node --test scripts/validate-data.test.mjs
✖ two rows in one locale claiming the same demand figure are refused (R1/KTD7) (1.372044ms)
ℹ tests 29
ℹ pass 28
ℹ fail 1
```

With the gate in place:

```
$ npm test
ℹ tests 29   ℹ pass 29   ℹ fail 0
ℹ tests 36   ℹ pass 36   ℹ fail 0
ℹ tests 7    ℹ pass 7    ℹ fail 0
```

```
$ npm run build
10:05:04 [@astrojs/sitemap] `sitemap-index.xml` created at `dist`
10:05:04 [build] 11 page(s) built in 8.04s
10:05:04 [build] Complete!
```

```
$ npm run validate:data
      45  noindex   es/cursor-alternativa
      40  noindex   es/granola-alternativa
excluded (1):
  en/perplexity-alternative — demand_monthly 8 below PAGE_MIN 10
```

## Why the committed table cannot express this

Every locale in `data/tools.json` happens to hold distinct figures, so reading
the table never surfaces the defect. It was found by probing a copy of the
table with one field changed — the eighth audit in this repo to close that way.

## Next

The R1 audit has now closed on the source string and the number. The remaining
candidate surface is the build-side assertion that checks a page's demand
sentence echoes *some* recorded string: if two rows can still share a figure
across locales, an assertion comparing one page's prose against another row's
source could still pass on a coincidence. Check whether that assertion pairs a
page with its own row's source by id rather than by value.