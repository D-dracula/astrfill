# SERP competition check — top queries from `data/tools.json` (2026-10-04)

**Purpose (option 2):** before scaling the page table to 30–50 pages, check who
actually ranks for the head "X alternative" queries the site targets, so the
first batch is built where a zero-authority site can win.

**Method & caveats (read first):**
- The configured search backend (SearXNG) returned **0 results for all
  long-tail/modified queries** during this pass; only the head terms
  ("slack alternative", "notion alternative", …) returned 10 results each.
  The SearXNG instance also appears **geolocated to DACH/Europe**: roughly
  half of every result set is `.de` content. Treat the sample as **directional
  (who is built into the SERP)**, not as Google-US ranking.
- G2 / Capterra / SoftwareAdvice were probed directly: `g2.com/slack/
  /alternatives` → 404 (their path has changed); `capterra.com` and
  `softwareadvice.com` → 403 bot-wall from this VPS. So the data below does
  **not** confirm or deny G2's presence — it is simply not visible in the
  SearXNG sample.
- Direct page probes that worked: `notion.so/alternatives` 200, `granola.ai`
  200.

## Head-term SERP composition (SearXNG sample, 10 results each)

| Query | Competitor classes in the sample | Small/new sites ranking |
|---|---|---|
| slack alternative | 3 media (heise, omr, ionos), 1 reddit, 4 vendors, 1 aggregator, 1 small blog | remotewize.com (#6), european-alternatives.eu (#2) |
| notion alternative | 2 reddit, 1 media (itsfoss), 1 small blog, 5 vendors, 1 aggregator | selbstaendig-im-netz.de (#2) |
| granola alternative | 7 small blogs + competitor "alternatives" pages, 1 reddit, 1 YouTube — **no G2/Capterra visible** | zackproser.com (#1), anarlog.so, muesli.works |
| cursor alternative | 7 vendor blogs, 2 reddit, 1 media | goodday.work, nxcode, eesel |
| raycast alternative | 2 reddit, 1 GitHub, 5 small/vendor blogs (incl. **clickup.com/de** #6), 1 producthunt, 1 YouTube | most of the list |

## Read

1. **"X alternative" SERPs are a mix, not a wall.** In 4 of 5 head terms,
   small independent blogs (one-person sites, vendor blogs) hold top-10 slots
   alongside reddit threads. G2/Capterra are not visible in any of the five
   samples (and may simply be filtered by SearXNG — unknown).
2. **The long-tail modifier is the opening.** Head terms (Slack: ~18k/mo
   global) are contested by media giants. The site's titles already carry the
   modifiers ("for small support teams", "for meeting notes", "for launcher
   power users") — that modifier is where a new site can rank, exactly the
   plan's R1 long-tail strategy. Demand expectation must be set on the
   *modifier* volume (typically 10–30 % of the head), not the head.
3. **Local-language SERPs are thinner.** The sample's DE results show small
   German blogs at #2 ("Notion-Alternativen"). The existing `de` page
   ("Notion-Alternativen für kleine Teams") is a realistic first win.
4. **Competitor "alternatives" pages are the real rival.** read.ai, Wispr
   Flow, AnythingLLM etc. all rank for "Granola alternative" from their own
   domains. An affiliate comparison site must look *more* neutral than them
   (they profit from steering to themselves; we profit from ranking). This is
   an editorial point, not a technical one: side-by-side tables, pricing,
   and "who it is not for" sections are what a neutral page can offer.
5. **vs-queries are a second, softer SERP.** The sample surfaced
   "granola-vs-muesli", "alfred vs raycast" ranking in their own right.
   `[tool] vs [tool]` pages have stronger commercial intent and (in the
   sample) thinner competition. Candidate template for the next batch —
   **not yet in the data table; would be a new need type** (plan change,
   requires R1 demand validation first).

## Decisions this supports

- **Build the first batch on the existing `alternative` need type** — the
  SERP is winnable in the modifier + local-language slice, and the pipeline
  (R7 scaling, memoized build) is ready for it.
- **Prioritise order for batch 1:** `de` Notion (thinnest realistic
  competition, page already qualified) → `en` Granola (weakest SERP of the
  five, no G2/Capterra visible) → `en` Raycast (small blogs only) → `en`
  Slack (broadest demand, hardest SERP) → `es` pages (language slice).
- **Add `vs` need type to the pipeline** only after the first `alternative`
  batch is indexed and clicks recorded — it is a scope addition to R4 and
   needs its own R1 demand check per pair.

## Reproduce

- Raw sample: `/root/cf_research/serp-proxy.json`
- Direct probes: G2 `/alternatives` paths (404), Capterra/SoftwareAdvice
  (403), `notion.so/alternatives` + `granola.ai` (200)
- Rerun when the search backend recovers: rerun the five head terms plus the
  five *long-tail* titles from `data/tools.json` verbatim (currently blocked
  by the backend's 0-result degradation for long queries).
