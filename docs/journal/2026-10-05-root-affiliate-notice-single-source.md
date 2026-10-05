# Run journal

## 2026-10-05 — the root index's affiliate sentence had three copies and no source

**Goal:** Ninth audit pass. The two previous runs made the affiliate disclosure
conditional; this pass looked at the remaining surfaces that make a claim about
monetization and at where each string lives.

**Finding:** The root index's sentence was the last one not owned by the locale
table. It existed as:

1. a hand-written `<p>` in `src/pages/index.astro`, wrapped in `<code>` markup, and
2. a literal grep — `'Some outbound links are affiliate links'` — in three separate
   assertions across two test files.

Every other string in the site has one source and the tests import it, so a copy edit
cannot desynchronize page and gate. This one had three, and the tests could only check
it by hardcoding English copy into the assertion — the same class of bug the
chrome-localization run was written to eliminate, left behind on the one sentence that
every visitor to `/` reads.

Probing the surrounding states first found nothing else: demand 60 approved (the only
enrolled row noindex) now agrees across root, hubs and page; a mixed approved/pending
table agrees; FAQ answers render the text their JSON-LD claims; JSON-LD titles match
rendered `<title>`; hreflang never points at a noindex page.

**Change:**
- `src/i18n/ui.mjs`: new `siteAffiliateNotice`. English only by design — `/` is the
  x-default picker and declares `lang="en"` — but it now has one source.
- `src/pages/index.astro`: renders `resolve('en').siteAffiliateNotice`.
- All three assertions import the key instead of grepping English prose.

The `<code>` wrapper had to go, and that is the part worth recording: an attribute
value in the table carries double quotes, Astro escapes them to `&quot;`, so a test
comparing the raw string to rendered HTML can never match it. The markup was not
recoverable without making the string unassertable — one source of truth beat
markup no gate could read. The isolated-build suite caught this immediately:
`the root index denies an affiliate link the site demonstrably carries`, which was my
own regression rather than the site's.

**Falsification:** the committed table renders no root notice (nothing is approved),
so on that data the assertion cannot fail — stated rather than glossed. Falsified in
the state where it matters: an approved row present plus the table's copy edited.
`✖ every page that can monetize discloses it in its own language (R8)` — 35/36.
Restored: 36/36, 6/6, 25/25.

**Evidence:**
```
$ npm run build
04:22 [build] 11 page(s) built / Complete!

$ npm test
ℹ tests 25 / ℹ pass 25 / ℹ fail 0    # validate-data
ℹ tests 36 / ℹ pass 36 / ℹ fail 0    # build assertions
ℹ tests  6 / ℹ pass  6 / ℹ fail 0    # build-in-isolation gates

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ before: string existed as template copy + 3 literal greps in 2 test files
$ after:  src/i18n/ui.mjs → template and all assertions import it

$ falsification (hardcoded copy in template + table copy edited, approved row present)
✖ every page that can monetize discloses it in its own language (R8) (9.71ms)
ℹ tests 36 / ℹ pass 35 / ℹ fail 1
```

**Process note, recorded because it nearly shipped:** a `git checkout src/i18n/ui.mjs`
run during falsification reverted the very change under test along with the injected
regression. The suite caught it immediately (4/6), but the lesson is the same one from
two runs ago — probe falsification needs the working copy kept clean between the
injection and the restore, not a bulk checkout that discards both.

**Next:** Unchanged human gates — affiliate enrollment (Typeform, then ClickUp via
PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is batch
volume toward 30–50 pages, gated on real `demand_monthly` values from Google Keyword
Planner's free tier (KTD7), which needs a Google Ads account from the operator.