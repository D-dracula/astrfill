# Run journal

## 2026-10-04 — the root index stops shipping as a placeholder

**Goal:** The next autonomous unit. Every prior run had finished its named unit
and left the same "next" note — human-gated deploy work — so this run audited
the built site instead of picking new scope, and found a shipped defect.

**Defect:** `dist/index.html` was still U1's placeholder:

```html
<h1 class="text-3xl font-bold">astrfill</h1>
<p class="mt-4 text-slate-600">Placeholder index — replaced by the locale hub
routes in U3.</p>
```

Its own comment said U3 would replace it; U3 did not. The consequences were
real, not cosmetic:

- It is indexable and was listed in `sitemap-0.xml` as `https://example.com/`,
  so the sitemap advertised a page with two words of content.
- Every generated page's breadcrumb renders a "Home" link to `/`, and U1's
  placeholder had no outbound link at all — the top of the internal-link graph
  was a dead end (R6).
- It carried no canonical, no hreflang and no JSON-LD, while every other page in
  the sitemap did.
- Nothing asserted any of this, so the U2/U3/U4 test suites were green over it.

The locale hubs had the second half of the same defect: indexable and in the
sitemap, but with no canonical, no hreflang and a generic
`"Alternatives by need — de"` title.

**Change:**
- `src/pages/index.astro` — real language picker. The locale list, page counts
  and page links come from `rankQualified(evaluateTable(...))`, the same gate
  the routes use, so a locale added by a later batch appears with no template
  edit (R3, R7). Adds the site's editorial rules and an affiliate-disclosure
  line so R8 is disclosed once at the entry point.
- `src/components/Seo.astro` — `affiliateUrl` is now optional and the `ItemList`
  node is gated on it. The root and hubs describe no single product, so
  emitting an `Offer` pointing at a `PLACEHOLDER-` affiliate URL there was
  structured data lying about the page.
- `src/pages/[locale]/[...slug].astro` — hubs render `Seo` (canonical +
  hreflang per serving locale + `x-default`), get a real title/description
  carrying their page count, and link back to `/` and to the sibling hubs so the
  graph is bidirectional instead of one-way.
- `scripts/build-assertions.test.mjs` — three new assertions: every
  non-product sitemap URL carries canonical + hreflang + JSON-LD and no
  ItemList; the root index is not the placeholder and links every hub and every
  qualified page; every indexable page is within two clicks of `/` and its hub
  links back to the root.

**Evidence:**
```
$ npm run build
04:05:17 [build] 11 page(s) built in 2.85s
04:05:17 [build] Complete!

$ npm run check
Result (14 files):
- 0 errors
- 0 warnings
- 0 hints

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0     # validate-data
ℹ tests 18 / ℹ pass 18 / ℹ fail 0     # build assertions (was 15)
✔ every non-product page in the sitemap carries canonical, hreflang and JSON-LD (9.79ms)
✔ the root index is a real navigation page, not the U1 placeholder (1.58ms)
✔ the internal link graph is navigable from the root (8.64ms)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0       # R7 scaling gate

$ SITE_URL=https://astrfill.pages.dev npm run build && node --test scripts/build-assertions.test.mjs
ℹ tests 18 / ℹ pass 18 / ℹ fail 0

$ grep -oE '<link rel="(canonical|alternate)"[^>]*>' dist/index.html
<link rel="canonical" href="https://astrfill.pages.dev/">
<link rel="alternate" hreflang="de" href="https://astrfill.pages.dev/de/">
<link rel="alternate" hreflang="en" href="https://astrfill.pages.dev/en/">
<link rel="alternate" hreflang="es" href="https://astrfill.pages.dev/es/">
<link rel="alternate" hreflang="x-default" href="https://astrfill.pages.dev/">
```

The three new assertions were checked against the pre-change code to confirm
they detect the defect rather than passing vacuously — stashing the three source
files and rebuilding gives:

```
✖ every non-product page in the sitemap carries canonical, hreflang and JSON-LD
✖ the root index is a real navigation page, not the U1 placeholder
✖ the internal link graph is navigable from the root
ℹ fail 3
AssertionError [ERR_ASSERTION]: /en/ is not linked from the root index
```

with the other 15 assertions still passing, so the new tests fail only on the
defect they were written for.

**Next:** Still human-gated and unchanged — affiliate enrollment submission
(operator account and payout details), Cloudflare Pages connection, GSC
verification, and setting the real `SITE_URL` before the first deploy.
`docs/deploy.md` carries the runbook. The remaining autonomous work under R4 is
volume toward the 30–50-page first batch, which needs real `demand_monthly`
values per new row from Google Keyword Planner's free tier (KTD7); free
suggestion endpoints confirm a query exists but publish no monthly volume, so
new rows cannot be admitted on that evidence alone.