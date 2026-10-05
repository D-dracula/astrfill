# A citation a reader could never open

Date: 2026-10-05

## What shipped

R5 makes every price on a page a claim read from a vendor's own page, and the
page says so in its own words: "the prices and features below come from the
sources cited at the bottom of this page". Nothing enforced that a citation was
a page a reader could open.

Probe: point `de/notion-alternative`'s first source and first pick at
`https://www.notion.com/pricing-2026-nonexistent-page` and
`https://anytype.io/pricing/definitely-not-a-real-plan`. All 36 build
assertions passed. The site would have published a verifiable-looking citation to
a 404 while telling the reader its prices were read from the vendor.

Reachability is a network property and cannot be asserted in a build, but the
*shape* of a citation can. `assertValidRows` now refuses a `picks[].url` or
`sources[].url` that is not a parseable absolute URL, is not https, names no real
vendor host (no dot, `localhost`, or a reserved `.example`), or carries
placeholder/marketing filler in its path. The filler list is exported as
`CITATION_PATH_FILLER` data rather than an open-ended blacklist, so the rule
stays inspectable and the fixtures name the same words.

## The shared-fixture defect the test exposed

Writing the test surfaced a real trap in the test file itself. `rowWith` was a
shallow spread of `baseRow`, so `content.picks` and `content.sources` were shared
mutable arrays across every fixture. The new test mutates
`row.content.picks[0].url`; on a shallow copy that rewrote `baseRow` for every
test that ran after it, and the *next* test failed on the previous test's URL.

This is the same class as the defect the previous gate found — `rejectedRow`
spreading `baseRow` meant two `de` refusal fixtures both inherited
`demand_monthly: 100`, so the fixtures were citing a figure no query produced.
Three gates in this repo have now turned up because a fixture was asserting
something its neighbour had already rewritten.

`rowWith` now deep-copies via `structuredClone`. It deliberately keeps the old
spread's other semantics: `assertValidRows` checks key *presence* (`field in
row`), so `affiliate_program: null` — how a fixture says "this locale has no
program" — must stay a present key holding null, never a deleted one. An
earlier attempt that deleted null keys broke three unrelated locale-qualification
tests, which is what proved the presence check is load-bearing.

## Evidence

Falsified against the previous logic before accepting the gate. Stashing only
`scripts/validate-data.mjs` (with a bare re-export of `CITATION_PATH_FILLER` so
the file still imports) makes the new test the only failure:

```
$ git stash push scripts/validate-data.mjs   # + stub export
$ node --test scripts/validate-data.test.mjs
ℹ tests 30
ℹ pass 29
ℹ fail 1
```

With the gate in place:

```
$ npm test
ℹ tests 30   ℹ pass 30   ℹ fail 0
ℹ tests 36   ℹ pass 36   ℹ fail 0
ℹ tests 7    ℹ pass 7    ℹ fail 0
```

```
$ npm run build
14:07:20 [@astrojs/sitemap] `sitemap-index.xml` created at `dist`
14:07:20 [build] 11 page(s) built in 4.08s
14:07:20 [build] Complete!
```

```
$ npm run validate:data
   18100  indexable  en/slack-alternative
    5400  indexable  en/granola-alternative
    2100  indexable  de/notion-alternative
    1300  indexable  es/slack-alternativa
      60  noindex   en/raycast-alternative
      45  noindex   es/cursor-alternativa
      40  noindex   es/granola-alternativa

excluded (1):
  en/perplexity-alternative — demand_monthly 8 below PAGE_MIN 10
```

## Why the committed table cannot express this

Every citation in `data/tools.json` is a real vendor URL, so reading the table
never surfaces the defect. It was found by probing a copy of the table with one
field changed — the ninth audit in this repo to close that way.

## Next

The R5 audit has now closed on the citation's shape, but shape is reachability's
proxy, not reachability itself. The remaining honest gap: a well-formed https URL
on a real hostname can still be a 404 or a 200 login wall. Worth one dedicated
run: walk every `picks[].url` and `sources[].url` in `data/tools.json` over the
network, record status codes, and decide from real evidence whether the site is
citing pages that exist.