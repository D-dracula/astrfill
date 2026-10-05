# The demand gate read the source but never the number

**Date:** 2026-10-05
**Requirements:** R1, KTD7 (a page earns its place on verified demand, and presents that demand as evidence)

## What shipped

Every R1 gate in this repo reads the *source* of a demand figure. The
build-side assertion checked that a page echoes its row's `demand_source` and
refuses a source naming another served locale — and that was the full extent
of it. No assertion anywhere compared the number a page prints against
`demand_monthly`. The template could hardcode any volume on any page and all
36 build assertions passed.

`every page states its own recorded demand source` now also asserts the page
prints its own figure, checked through `Intl.NumberFormat(row.locale)` rather
than the raw integer: the German page must show `2.100`, so a naive
stringification of `2100` fails for the right reason. The figure is then
required to sit inside a demand sentence, so an assertion cannot be satisfied
by the number appearing somewhere incidental. The escaped regexp matters for
the same reason — `2.100` unescaped would let `.` match any character.

## Evidence

Falsified before accepting, on a real isolated build. The probe hardcoded
`n: '18,100'` in the demand sentence — the site's largest figure — so all
seven pages claimed it:

```
$ npm run build && node --test scripts/build-assertions.test.mjs
12:04:15 [build] 11 page(s) built in 5.28s
✖ every page states its own recorded demand source (R1/KTD7) (14.343432ms)
ℹ tests 36
ℹ pass 35
ℹ fail 1

AssertionError [ERR_ASSERTION]: /en/granola-alternative/ does not print its
own demand figure (expected "5,400" for demand_monthly 5400)
```

With the probe reverted:

```
$ npm run build
12:05:40 [@astrojs/sitemap] `sitemap-index.xml` created at `dist`
12:05:40 [build] 11 page(s) built in 3.01s

$ npm test
ℹ tests 29
ℹ pass 29
ℹ fail 0
ℹ tests 36
ℹ pass 36
ℹ fail 0
ℹ tests 7
ℹ pass 7
ℹ fail 0
```

Rendered figures, one per locale, confirming the check is not vacuous and that
each locale's own format reaches the page:

```
dist/en/granola-alternative/index.html   5,400 searches per month …
dist/de/notion-alternative/index.html    2.100 Suchanfragen pro Monat …
dist/es/cursor-alternativa/index.html    45 búsquedas al mes …
dist/es/slack-alternativa/index.html     1300 búsquedas al mes …
```

## Why the committed table cannot express this

Every row's number was correct and each source named its own locale, so the
defect was unreachable by reading `data/tools.json` — it lived in the template,
not the data. Eighth audit in this repo closed by probing a copy rather than
trusting the table.

## Next

The R1 audit's remaining candidate is any surface that reports a figure it did
not itself measure. Close to done; after that the plan's own next unit is U4
step 1 (secure one real affiliate enrollment), which needs credentials the
user holds.