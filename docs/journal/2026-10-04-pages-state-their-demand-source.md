# Run journal

## 2026-10-04 — pages state their own recorded demand source

**Goal:** Third audit pass over the built output, after the deploy-origin fix.
Continue reading the rendered pages for claims the site makes about itself.

**Finding:** Every page's demand block ended with "Source: Google Keyword Planner
(free tier)." — a string baked into `demandSentence` in the locale table. But KTD7
requires each `demand_monthly` to carry the source it came from, and
`data/tools.json` records one per row: "Google Keyword Planner, free tier, worldwide,
en, fetched 2026-10-03". The template ignored it. The committed rows happen to say the
same thing, so this looked correct; the R7 scaling gate's synthetic row does not — it
records "Synthetic row added by scripts/scaling-spot-check.test.mjs (R7 gate)" — so
that gate was building a page asserting a measurement it never made. A row sourced
from anything else would have shipped the same false claim.

**Change:**
- `src/i18n/ui.mjs`: `demandSentence` takes `{source}` in all three locales, keeping
  the localized "Source:"/"Quelle:"/"Fuente:" wording.
- `[locale]/[...slug].astro`: `demandSource` is passed through `getStaticPaths` and
  fills that placeholder, falling back to `unrecorded` rather than naming a tool.
- `scripts/build-assertions.test.mjs`: new test `every page states its own recorded
  demand source (R1/KTD7)` — each built page must contain its row's own
  `demand_source` and must never leak an unfilled `{source}`.

**Falsification:** hardcoded the tool name back into the template and rebuilt —
`/en/slack-alternative/ does not state its recorded demand_source ("Google Keyword
Planner, free tier, worldwide, en, fetched 2026-10-03")`, and only that test failed.
Restored: 30/30.

**Evidence:**
```
$ npm run build
12:15:35 [build] 11 page(s) built in 3.03s
12:15:35 [build] Complete!

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0    # validate-data
✔ every page states its own recorded demand source (R1/KTD7) (6.30ms)
ℹ tests 30 / ℹ pass 30 / ℹ fail 0    # build assertions (was 29)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0      # scaling gate

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ rendered sources (was: "Source: Google Keyword Planner (free tier).")
en/slack-alternative   Source: Google Keyword Planner, free tier, worldwide, en, fetched 2026-10-03.
de/notion-alternative  Quelle: Google Keyword Planner, free tier, worldwide, de, fetched 2026-10-03.
es/cursor-alternativa  Fuente: Google Keyword Planner, free tier, worldwide, es, fetched 2026-10-03.
```

**Next:** Unchanged human gates — affiliate enrollment, Cloudflare Pages, GSC
verification, real `SITE_URL` before first deploy; runbook in `docs/deploy.md`. Under
R4 the remaining autonomous work is batch volume toward 30–50 pages, gated on real
`demand_monthly` values from Google Keyword Planner's free tier (KTD7) — and this run
is the reason that gate matters rather than ceremony: the page must be able to say
where each number came from.