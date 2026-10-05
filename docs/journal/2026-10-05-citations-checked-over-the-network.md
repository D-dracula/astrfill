# Run journal

## 2026-10-05 — the citations were checked over the network, and nine were stale

**Goal:** The previous run added an offline gate on the *shape* of a citation (https,
a real hostname, no placeholder filler) and closed by naming what it could not do:
reachability. That was the next unit, and it is a different kind of check — a script,
run deliberately, with its result recorded rather than gated on.

**Why not a test:** a build gate that depends on a third party's uptime fails for
reasons unrelated to the code, and the habit of re-running it until it passes is worse
than no gate. So `scripts/check-citations.mjs` is deliberately run, its output
committed to `docs/citation-check.md`, and wired to `npm run check:citations`.

**What it found.** All 30 citations answer 2xx, but nine were pointing somewhere other
than where the reader should land — none of it visible to the offline gate:

- **`coda.io/pricing` redirects to `superhuman.com/plans/docs`.** Coda is now sold by
  Superhuman. A reader following our citation landed on a different company's pricing
  page while our German page named Coda and quoted its plans. The figures are
  unchanged (€12 / €15 / €33 / €40 per Doc Maker, read off the Superhuman page), but
  the vendor a reader finds is not the one we name. Citation and intro updated.
- **`microsoft.com/microsoft-teams/` geo-redirects.** From this host it landed on
  `/de-de/`, so an English page cited a German page. Now pinned to the en-us URL.
- Six canonicalisations the reader would have absorbed without noticing: Fathom's
  rebrand to `fathom.ai` (×4), LaunchBar's move under `/products/`, and host/trailing
  -slash canonicals for Trae, Anytype and Craft. Each now points at its landing page
  directly rather than a hop we ask the reader to trust.

**One declared bot wall.** `microsoft.com/es-es/microsoft-teams/` returns 403 to a
scripted request *and* serves the same wall to a browser session on this IP, while
resolving normally for a reader elsewhere. It is listed in `KNOWN_BOT_WALLS` with the
evidence in the doc, and reported in its own section — not folded into the pass count,
because a declared exception that reads as a pass is how a check stops being a check.

**Evidence:**
```
$ npm run check:citations
citations: 30
  ok   200  https://superhuman.com/plans/docs        (was coda.io/pricing)
  ok   200  https://www.fathom.ai/pricing            (was fathom.video/pricing)
  ok   200  https://www.obdev.at/products/launchbar/index.html
  ok   200  https://www.microsoft.com/en-us/microsoft-teams/group-chat-software/
  ...
bot-walled, declared (not counted as failures): 1
  403 https://www.microsoft.com/es-es/microsoft-teams/  (pick, cited by es-slack-alternativa)
EXIT=0

$ npm run build → 11 page(s) built, Complete!
$ npm test
ℹ tests 30 / ℹ pass 30 / ℹ fail 0    # validate-data
ℹ tests 36 / ℹ pass 36 / ℹ fail 0    # build assertions
ℹ tests  7 / ℹ pass  7 / ℹ fail 0    # build-in-isolation gates
$ npm run check
- 0 errors / - 0 warnings / - 0 hints
```

**What the check cannot do,** recorded in the doc: it cannot tell whether the landing
page still contains the price the page quotes. That needs a human reading the
citation against the sentence — which is why each source carries a `retrieved` date,
and why the Coda case had to be read rather than fetched.

**Next:** Unchanged human gates — affiliate enrollment (Typeform, then ClickUp via
PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is batch
volume toward 30–50 pages, gated on real `demand_monthly` values from Google Keyword
Planner's free tier (KTD7), which needs a Google Ads account from the operator.