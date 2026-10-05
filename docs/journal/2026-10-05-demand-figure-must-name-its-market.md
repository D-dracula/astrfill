# A demand figure whose source names no market

**Date:** 2026-10-05
**Commit:** `9a18ec9`
**Requirements:** R1, KTD7 (demand is measured per locale, and the page presents its source as that measurement's evidence)

## What shipped

Every page renders one evidentiary sentence: a monthly search volume beside
the row's `demand_source`. `assertValidRows` already refused a source naming a
*different* served locale. It said nothing about a source naming none — so
`"Internal research, no keyword tool"` beside "45 búsquedas al mes" validated
clean, and the figure shipped unattributed. The reader cannot tell an English
volume from a Spanish one.

The fix refuses a `demand_source` that names no served locale, reusing the
`demandSourceLocales` predicate already in the module. It is now computed once
per row instead of twice.

Two bits of unfinished work in the same diff were closed out: a
`DEMAND_SOURCE_SHAPE_WORDS` vocabulary that no rule consumed (with a duplicate
`'volume'` entry) was withdrawn rather than shipped dead, and the
rejected-enrollment test fixtures were given their own `locale` and
`demand_source` — they were themselves the defect, citing a market their row
was not filed under.

## Evidence

Falsified against the previous logic before accepting the gate — stashing only
`scripts/validate-data.mjs` makes the new test fail, so the test tests the gate:

```
$ git stash push scripts/validate-data.mjs && node --test scripts/validate-data.test.mjs
✖ a demand_source that names no market at all is refused (R1/KTD7) (3.491334ms)
ℹ pass 27
ℹ fail 1
```

With the gate in place:

```
$ npm test
ℹ tests 28   ℹ pass 28   ℹ fail 0
ℹ tests 36   ℹ pass 36   ℹ fail 0
ℹ tests 7    ℹ pass 7    ℹ fail 0
```

```
$ npm run build
08:07:59 [@astrojs/sitemap] `sitemap-index.xml` created at `dist`
08:07:59 [build] 11 page(s) built in 5.14s
08:07:59 [build] Complete!
```

## Why the committed table cannot express this

Every row in `data/tools.json` happens to name its own locale, so the defect
has never been reachable by reading the table. Both this gate and the
preceding "names another locale" gate were found by probing a copy of the
table with one field changed — the seventh audit in this repo to close that
way.

## Next

Continue the R1 audit for surfaces that answer the demand question. The
remaining candidate is any page-level assertion that checks a demand sentence
echoes *some* string without checking the string is about that page's market —
the build-side `every page states its own recorded demand source` assertion
was hardened in the same diff for exactly this reason.