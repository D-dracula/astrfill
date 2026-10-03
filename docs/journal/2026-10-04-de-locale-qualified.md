# Run journal

## 2026-10-04 — batch two: `de` qualified under R2

**Goal:** The autonomous next unit named by the previous run — research and add
validated rows for the deferred `de` locale once a program accepting German
publishers is verified (R2/R3).

**Finding:** The deferral was based on absence of evidence, not evidence of absence.
Awin operates a full German-language publisher surface. `https://www.awin.com/de/publisher`
states verbatim: "Brauche ich eine große Reichweite, um loszulegen? Nein. Eine
Mindestanzahl an FollowerInnen ist nicht erforderlich." `https://www.awin.com/de/publisher-terms`
shows the AWIN AG Publisher-AGB governing EU-tax-resident publishers, and
`https://ui.awin.com/publisher-signup/de/awin/step1` is an open, ungated signup.
Three German-market advertiser programmes with open applications were read in the
Awin DE directory: StudySmarter DE (id 130235), gurado DE (id 112830), comspot DE
(id 16001).

**Change:**
- `data/tools.json`: `de/notion-alternative` gets a verified `affiliate_program`
  (Awin AWIN AG), an `affiliate_program_source` quoting the three pages above, a
  four-entry shortlist, a refreshed `rejected_for_launch`, and authored German
  content (intro, three picks with pricing read off the vendors' own pricing pages,
  four FAQ entries, four cited sources). Enrollment stays `pending` and the
  affiliate URL stays a labelled placeholder — submission needs operator account and
  payout details, which is a human gate.
- `astro.config.mjs`: `i18n.locales` moves from `['en']` to `['en', 'es', 'de']`,
  matching the locales validation actually serves (KTD4/R3). The config comment
  claiming `en` was a placeholder is replaced.
- `scripts/build-assertions.test.mjs`: two assertions were coupled to `de` being
  deferred and would have been satisfied by a lie. The R5 test now derives the
  sample batch from the gate's own `selectSampleBatch(rows, 5)` and asserts every
  batch row carries content, instead of counting rows that happen to have content.
  The deferred-locale test no longer requires the table to defer a locale; it now
  asserts the real invariant — a locale directory in `dist/` exists if and only if
  that locale has qualified rows — skipping non-locale directories like `_astro`.

**Evidence:**
```
$ npm run validate:data
rows: 8
qualified: 7
indexable: 4
locales with program: en, es, de
   18100  indexable  en/slack-alternative
    5400  indexable  en/granola-alternative
    2100  indexable  de/notion-alternative
    1300  indexable  es/slack-alternativa
      60  noindex   en/raycast-alternative
      45  noindex   es/cursor-alternativa
      40  noindex   es/granola-alternativa
excluded (1):
  en/perplexity-alternative — demand_monthly 8 below PAGE_MIN 10

$ npm run build
00:17:25   ├─ /de/notion-alternative/index.html (+16ms)
00:17:25 [build] 11 page(s) built in 8.34s
00:17:25 [build] Complete!

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0    # validate-data
ℹ tests 14 / ℹ pass 14 / ℹ fail 0    # build assertions
✔ every sample-batch page carries real authored content, not placeholders (R5) (19.43ms)
✔ adding a qualified row yields a new URL with no template edits (R7 scaling gate) (28470ms)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0      # scaling gate

$ grep -o '<loc>[^<]*</loc>' dist/sitemap-0.xml
https://example.com/de/notion-alternative/   # now indexed (demand 2100 ≥ INDEX_MIN)
```

**Next:** Still human-gated and unchanged — affiliate enrollment submission
(operator account + payout details), Cloudflare Pages connection, GSC verification,
and setting the real `SITE_URL` in `astro.config.mjs` and
`scripts/build-assertions.test.mjs` before the first deploy. `docs/deploy.md` carries
the runbook. Next autonomous work is batch volume: extend the authored sample batch
toward the 30–50-page first batch per R4, in `de` and `es` where validation shows
demand.