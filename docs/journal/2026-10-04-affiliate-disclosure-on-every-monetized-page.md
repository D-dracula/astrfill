# Affiliate disclosure on every monetized page (R8)

**Goal:** R8 monetizes the site through affiliate links alone. Every page that can
render the affiliate CTA must disclose the commercial relationship on that page,
in its own language. None of them did.

**Defect:** the site had exactly one sentence about affiliate links, at the bottom
of the English root index — and the pages that actually render the CTA said nothing.
`/en/slack-alternative/` showed a "See the top pick" button and an enrollment
note explaining the tracking link, but never that a click may pay us a commission.
The moment U4 step 1 replaces `PLACEHOLDER-*` with a real URL, that page becomes a
monetized page with no disclosure on it.

This is not only a compliance point. `docs/affiliate-shortlist.md` records
Kinsta's published rejection criterion verbatim: "Websites without an affiliate
disclosure" — a site that fails it is rejected at enrollment, which is one of the
human gates blocking U4 today. The same research is what put ClickUp at the top
of the shortlist, so getting disclosure right is on the critical path for R9.

**Change:**
- `src/i18n/ui.mjs`: new `affiliateDisclosure` key in all three locale tables
  (en/es/de), each stating that some outbound links are affiliate links, that a
  purchase through one may pay astrfill a commission at no extra cost to the
  reader, that it never changes the ranking, and where the pricing came from.
  Not derived from the English string — each is written for its own market, since
  a machine translation of a legal disclosure is not a disclosure.
- `src/pages/[locale]/[...slug].astro`: rendered with `data-affiliate-disclosure`
  in the demand/CTA section of every product page (above the shortlist, next to
  the CTA it qualifies) and on every locale hub, which is an indexable landing
  page and therefore also discloses.
- `scripts/build-assertions.test.mjs`: new test `every page that can monetize
  discloses it in its own language (R8)` — asserts the disclosure is present on
  every qualified product page and every locale hub, and that no non-English
  locale reuses the English sentence verbatim (KD5). Imports `supportedLocales`
  from the same table the templates render from, so the check cannot drift from
  the copy.

**Verification — RED before implementation:**
```
$ node --test scripts/build-assertions.test.mjs
✖ every page that can monetize discloses it in its own language (R8) (5.333177ms)
ℹ pass 30
ℹ fail 1
```

**Verification — GREEN:**
```
$ npm run build
14:05:09 [build] 11 page(s) built in 4.21s
14:05:09 [build] Complete!

$ npm test
ℹ pass 19   # validate-data
ℹ pass 31   # build assertions (was 30)
ℹ pass 1    # R7 scaling gate
ℹ fail 0 / 0 / 0

$ npm run check
- 0 errors / - 0 warnings / - 0 hints
```

**Falsification:** replaced the rendered disclosure with `ui.cta` in the product
template and rebuilt —
`AssertionError: /en/slack-alternative/ renders no affiliate disclosure in en`,
pass 30 / fail 1, only that test failing. Restored: 31/31. The assertion reads the
rendered copy, not a constant, so it cannot pass vacuously.

**Rendered result (was: nothing):**
```
en/slack-alternative   Some outbound links on this page are affiliate links. If you click one and
                        buy through it, astrfill may earn a commission at no extra cost to you…
de/notion-alternative   Einige ausgehende Links auf dieser Seite sind Affiliate-Links. Wenn Sie einen
                        anklicken und darüber etwas kaufen, kann astrfill eine Provision erhalten…
es/slack-alternativa    Algunos enlaces salientes de esta página son enlaces de afiliado. Si haces
                        clic en uno y compras a través de él, astrfill puede recibir una comisión…
```

**Next:** unchanged human gates — affiliate enrollment (now with the disclosure
Kinsta's criteria require), a real `SITE_URL`, Cloudflare Pages, and GSC
verification; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work
is batch volume toward 30–50 pages, gated on real `demand_monthly` values from
Google Keyword Planner's free tier (KTD7).