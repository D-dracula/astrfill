# Noindex pages are unlinked from the internal crawl graph

**Unit:** U4 (R6/R7 follow-through on KTD8). U1–U3 are complete and U4's remaining
steps are human-gated, so this run took the autonomous work still open under R4:
a requirement-coverage review of the built artifact.

**Goal:** Every internal link in `dist/` resolves to a page Google is willing to
index, so the crawl-budget split KTD8 defines is actually enforced by the link
graph and not only by the `noindex` meta and the sitemap filter.

## Defect

KTD8 splits each batch into two tiers: a row at or above `PAGE_MIN` earns a page,
and only a row at or above `INDEX_MIN` earns indexing. Below the second threshold
the page still builds, but renders `<meta name="robots" content="noindex, follow">`
and is dropped from the sitemap. The rationale recorded in the plan is that the
lower tier "must not spend crawl budget competing with the pages that qualify for
indexing."

Only the sitemap filter and the meta tag enforced that. Every *navigational*
surface still linked the full qualified set:

```
$ grep -o 'href="/[a-z][a-z]/[^"]*"' dist/en/index.html   # before
href="/de/"
href="/en/granola-alternative/"
href="/en/raycast-alternative/"      # noindex, demand 60
href="/en/slack-alternative/"
href="/es/"
```

`/es/` linked both of its noindex rows, and every product page listed all of its
locale's rows as siblings, so `/es/slack-alternativa/` linked the noindex
`/es/granola-alternativa/`.

This defeats the tier for two reasons. `noindex, follow` explicitly permits
following, so the meta does not stop a crawler arriving at the excluded page by
link — it only asks Google not to store it. And the links came from the site's
highest-authority pages: `/` and the locale hubs are all in the sitemap. The
excluded pages were being advertised from exactly the URLs the sitemap tells
Google to crawl first.

It is the same contradiction the earlier hreflang gate exists to catch, in the
internal-link direction instead of the annotation direction. Both halves of KTD8's
promise — "keep crawl budget on the validated pages" — were being broken by the
half nobody had gated.

## Why no existing gate caught it

`every internal hub and sibling link resolves to a file in dist/` walks every
`href` in every page and asserts the target exists. These links resolved. A noindex
page is a real, correctly-built page; the defect was that it should not have been
linked, not that the link was broken. Link *resolution* and link *eligibility* are
different properties and only the first was asserted.

## Fix

Three navigational surfaces now link the indexable set only:

- `src/pages/index.astro` — the root picker lists indexable rows and reports
  `totalPages` from the same set, so the visible count matches the list.
- `src/pages/[locale]/[...slug].astro` — the locale hub lists indexable rows, and
  sibling links are drawn from the locale's indexable rows.
- Hub emission is now conditional on a locale having at least one indexable row.
  A locale whose rows are all below `INDEX_MIN` gets no hub rather than an
  indexable sitemap entry with an empty list, and its hreflang alternates stop
  naming a hub route that was never emitted.

The noindex pages themselves are untouched: they still build, still carry their
`noindex` meta, and still render their own hub and sibling links. R1's `PAGE_MIN`
tier is what earns them a page, and a row whose demand rises above `INDEX_MIN` in
a later batch rejoins the graph with no template edit.

## Gates

New assertion `no internal link points at a noindex page (KTD8)` in
`scripts/build-assertions.test.mjs` scans every `index.html` in `dist/` for any
`href` whose target is in the noindex set. Three pre-existing assertions derived
their expected counts from the qualified rows rather than the indexable ones and
now assert the corrected behaviour: the root-index navigation test, `each locale
hub is written in its own language`, and `every hub string takes its plural from
the locale table`. The root-index test also gained the converse assertion, so the
fix cannot be satisfied by emptying the picker.

## Falsification

Two independent reverts, each rebuilt and asserted:

- The new gate alone against the pre-fix build:
  `internal link to the noindex page /en/raycast-alternative/ in index.html`.
- Forcing `const indexable = qualified;` in `src/pages/index.astro` and rebuilding:
  both new assertions fail — the noindex-link scan and
  `root index links the noindex page /en/raycast-alternative/` — at 31/33.

## Evidence

```
$ npm run build
18:07:01 [build] 11 page(s) built in 4.07s
18:07:01 [build] Complete!

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0    # validate-data
ℹ tests 33 / ℹ pass 33 / ℹ fail 0    # build assertions (was 32)
ℹ tests  2 / ℹ pass  2 / ℹ fail 0    # scaling gates

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ falsification (indexable = qualified)
AssertionError: internal link to the noindex page /en/raycast-alternative/ in index.html
AssertionError: root index links the noindex page /en/raycast-alternative/
ℹ pass 31 / ℹ fail 2
```

Built state after the fix — hubs link indexable rows only, all 11 pages still build,
sitemap unchanged at 8 URLs:

```
$ grep -o 'href="/[a-z][a-z]/[^"]*"' dist/en/index.html
href="/de/"
href="/en/granola-alternative/"
href="/en/slack-alternative/"
href="/es/"

$ ls -d dist/en/raycast-alternative dist/es/cursor-alternativa dist/es/granola-alternativa
dist/en/raycast-alternative  dist/es/cursor-alternativa  dist/es/granola-alternativa

$ grep -o '<loc>[^<]*</loc>' dist/sitemap-0.xml | wc -l
8
```

## Next

Unchanged human gates — affiliate enrollment (Typeform first, then ClickUp via
PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is
batch volume toward 30–50 pages, gated on real `demand_monthly` values from Google
Keyword Planner's free tier (KTD7), which needs a Google Ads account from the
operator. As the batch grows, the new gate scales with it: it reads the noindex set
from the same validation gate the build uses, so a row crossing `INDEX_MIN` in a
later batch is asserted into the graph automatically.