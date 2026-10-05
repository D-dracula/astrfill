# Run journal

## 2026-10-05 — a page promised a source for its prices and cited one blog instead

**Goal:** the previous run checked that every citation is *openable*. That is the
reachability half of R5; the other half is whether the citation list actually covers
the prices printed above it. Nothing checked that.

**The defect.** Every page carries an evidence note in its own words — "the prices
and features in the shortlist below come from the sources cited at the bottom of this
page" — and R5 makes authored research the deliverable. But a citation was only ever
asked whether it was https and had a real hostname, never whether it was the vendor
being priced. So `/en/granola-alternative/` printed three vendors' prices and cited
one blog post about them:

```
Fathom     "roughly $15/user/month billed annually"
Otter.ai   "about $8.33/user/month billed annually"
Fireflies  "about $10/user/month billed annually"
sources:   granola.ai only
```

Five of the eight authored pages did this. The committed table cannot express the
defect for the rows that matter — `de-notion-alternative`, `es-granola-alternative`
and `es-cursor-alternativa` *do* cite every vendor they price — so reading the table
proved nothing either way. It took a probe on a copy.

**The gate.** `assertValidRows` now refuses a pick whose `pricing` states a currency
figure when no source on that page cites that pick's vendor. The obligation is
per-vendor, not per-page: a third-party comparison is not the vendor's price list,
whatever it happens to say. Scoped to currency figures deliberately — a pick with no
price ("Self-hosted, open-source core; cost is infrastructure only") asserts nothing
a citation could support, and demanding one would force exactly the filler citations
this gate exists to prevent.

**What following the citations to the vendors found.** That is the more serious half.
Reading the pages in order to write the citations is what proved the prices were
stale, and reachability could never have shown it — every one of these URLs answers
200:

- **Microsoft no longer publishes $1.60–$3.20 per user/month.** The Business
  comparison page now shows Basic $7.00, Standard $23.50, Premium $32.00 paid yearly.
  The English *and* Spanish Slack pages carried the old range, attributed to
  "Microsoft's own price list". Both corrected and now cited.
- **Fathom's free tier is not capped at 5 AI summaries** — the page says "Unlimited
  meetings captured & instant AI summaries" — and Team is $15/user/month with a
  2-user minimum, not annual-billed.
- **Fireflies' free tier stores 400 minutes per team, not 800.**

Three prices across two pages were wrong, and the site's own citation discipline is
what caught them. That is the argument for R5.

**Two of my own test assertions were wrong before the gate was trustworthy**, both
found by falsifying it against the old logic rather than by reading it:

1. The shared fixture put every host under `example.com`, which reduces to one
   registrable domain — so "is this the same vendor?" was a tautology and the
   per-vendor assertions passed for the wrong reason. The fixture now uses two
   distinct domains and cites both, which is what made an *existing* test fail first.
2. I asserted `"Free: 0 EUR mit 1500 Blöcken"` was not a price. It is one — a free
   tier's price is still a price claim, and `de/notion-alternative` correctly cites
   craft.do for it. The gate was right; the assertion was not.

**Evidence:**
```
$ node scripts/validate-data.mjs            # before the data fix
validation failed: row 0: pick "Microsoft Teams" states a price ("Bundled inside
Microsoft 365 business plans; Microsoft's own price list puts Tea") but no source on
this page cites microsoft.com — the page tells the reader its prices come from the
sources it lists, so a vendor's price must be cited from that vendor (R5).
Cited domains: rock.so, slack.com

$ npm run build → 11 page(s) built in 3.20s / Complete!
$ npm test
ℹ tests 33 / ℹ pass 33 / ℹ fail 0    # validate-data (was 30)
ℹ tests 36 / ℹ pass 36 / ℹ fail 0    # build assertions
ℹ tests  7 / ℹ pass  7 / ℹ fail 0    # build-in-isolation gates
$ npm run check        → - 0 errors / - 0 warnings / - 0 hints
$ npm run check:citations → citations: 34, all 2xx, exit 0
  ok 200 https://www.microsoft.com/en-us/microsoft-365/business/compare-all-microsoft-365-business-products
  ok 200 https://www.fathom.ai/pricing
  ok 200 https://otter.ai/pricing
  ok 200 https://fireflies.ai/pricing
```

**What is still open, deliberately.** Nothing — offline or online — compares a quoted
figure against the text on the landing page. That is precisely how $1.60–$3.20
survived while Microsoft published $7.00. Recorded in `docs/citation-check.md`: the
citation is openable, it is the vendor's own, and the figure was read off it on the
`retrieved` date. It is not a claim that the figure is current. Closing that needs a
capture of the vendor page's text beside the figure, which is a larger change than a
citation check and is not this unit.

**Next:** unchanged human gates — affiliate enrollment (Typeform, then ClickUp via
PartnerStack), Cloudflare Pages, GSC verification, a real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is batch
volume toward 30–50 pages, gated on real `demand_monthly` values from Google Keyword
Planner's free tier (KTD7), which needs a Google Ads account from the operator.