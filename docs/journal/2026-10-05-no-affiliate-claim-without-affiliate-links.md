# Run journal

## 2026-10-05 — the site claimed affiliate links it did not have

**Goal:** Follow-up on the refused-enrollment run. That run made `rejected` render a
refusal notice instead of a promise of future approval. Reading the result exposed a
second, larger problem in the same sentence.

**Finding:** Every page carried the affiliate disclosure:

> "Some outbound links on this page are affiliate links. If you click one and buy
> through it, astrfill may earn a commission…"

The site has **no affiliate link at all** — every row is `pending`, so the CTA is an
inert `<span>` and nothing on any page carries `rel="sponsored nofollow"`. All seven
pages and all three hubs asserted a commercial relationship they had no link to back.

On a page whose enrollment was refused it was worse than merely false. `/de/` under
the refusal fix read, in order:

```
Das Programm hat die Anmeldung dieser Website abgelehnt.
Diese Seite enthält daher keinen Affiliate-Link und verdient daran nichts.
Einige ausgehende Links auf dieser Seite sind Affiliate-Links.   ← contradicts the line above
```

The same error on the root index, in its own English words: "Some outbound links are
affiliate links."

The obligation added two runs ago was unconditional, and unconditional is wrong in the
other direction. R8 requires disclosure where a monetized link sits; it does not
require a site to invent a relationship it does not have — and Kinsta's criterion,
which the disclosure was written for, is about disclosing links, not claiming them.

**Change:**
- `[locale]/[...slug].astro`: the product-page disclosure renders only when that page
  carries a live link; the hub disclosure only when the site has an approved row
  anywhere (a hub's own links are internal ones). `siteAffiliateLive` is computed from
  the qualified rows and passed through `getStaticPaths`.
- `src/pages/index.astro`: same gate on the root index's sentence.
- `scripts/build-assertions.test.mjs`: the R8 assertion now checks both directions,
  plus the strongest form — a page has a `rel="sponsored"` link **iff** it carries the
  disclosure — and asserts the hubs and root agree with the site's enrollment state.
- `scripts/scaling-spot-check.test.mjs`: the approved-enrollment test now also asserts
  that once a row is approved, the hubs and root **gain** the disclosure. Without that
  the fix could have shipped as "the disclosure never renders", which no assertion
  would have caught.

**Falsification:** reinstated the unconditional disclosure on pages, hubs and root —
the pre-fix behaviour — and the R8 assertion failed while the other 35 passed.
Restored: 36/36, 5/5, 24/24.

**Evidence:**
```
$ npm run build
00:33:06 [build] 11 page(s) built in 4.18s
00:33:06 [build] Complete!

$ npm test
ℹ tests 24 / ℹ pass 24 / ℹ fail 0    # validate-data
ℹ tests 36 / ℹ pass 36 / ℹ fail 0    # build assertions
ℹ tests  5 / ℹ pass  5 / ℹ fail 0    # build-in-isolation gates
  ✔ approved enrollment turns the CTA into a live sponsored link (R8/U4 step 1)

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ dist/ after (no enrollment approved anywhere)
pages: data-affiliate-disclosure count = 0 on all pages, all hubs, root
$ falsification (unconditional disclosure reinstated)
✖ every page that can monetize discloses it in its own language (R8) (7.20ms)
ℹ tests 36 / ℹ pass 35 / ℹ fail 1
```

**Next:** Unchanged human gates — affiliate enrollment (Typeform, then ClickUp via
PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. When enrollment happens the disclosure returns on
exactly the pages that carry the link, and a gate now proves it. Under R4 the
remaining autonomous work is batch volume toward 30–50 pages, gated on real
`demand_monthly` values from Google Keyword Planner's free tier (KTD7), which needs a
Google Ads account from the operator.

The recurring lesson, fifth instance: each fix closed a hole in one direction and the
next pass found the claim in the opposite direction. A gate that asserts a *relationship
between two facts* — sponsored link ⟺ disclosure, indexable ⟺ authored content — is
what catches both, and asserting one side alone is what leaves the other open.