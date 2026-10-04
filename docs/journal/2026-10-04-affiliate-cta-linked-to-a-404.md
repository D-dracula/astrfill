# Run journal

## 2026-10-04 — the affiliate CTA was a sponsored link to a 404

**Goal:** The next autonomous unit. Every prior run had finished its named unit
and left the same "next" note — human-gated deploy work — so this run audited
the built output again and found a second shipped defect on the pages R8 exists
to monetize.

**Defect:** all 7 qualified pages rendered the primary CTA as a *clickable*
anchor whose `href` was the bare relative token `PLACEHOLDER-<id>`:

```html
<a class="mt-4 inline-block rounded-md bg-slate-900 …"
   href="PLACEHOLDER-en-slack-alternative" rel="sponsored nofollow">See the top pick</a>
```

A relative href resolves against the page URL, so that CTA pointed at
`https://<site>/en/slack-alternative/PLACEHOLDER-en-slack-alternative` — a 404
on our own domain. It was the site's only outbound commercial element and it
was styled as the primary call to action.

```bash
# resolve every sponsored href against its page's own directory
BROKEN dist/en/slack-alternative/index.html -> PLACEHOLDER-en-slack-alternative
BROKEN dist/en/raycast-alternative/index.html -> PLACEHOLDER-en-raycast-alternative
BROKEN dist/en/granola-alternative/index.html -> PLACEHOLDER-en-granola-alternative
BROKEN dist/es/granola-alternativa/index.html -> PLACEHOLDER-es-granola-alternative
BROKEN dist/es/slack-alternativa/index.html -> PLACEHOLDER-es-slack-alternativa
BROKEN dist/es/cursor-alternativa/index.html -> PLACEHOLDER-es-cursor-alternativa
BROKEN dist/de/notion-alternative/index.html -> PLACEHOLDER-de-notion-alternative
```

Three things made it worse than a broken link:

1. **R9 is measured on the first affiliate click.** A CTA that 404s cannot
   produce one, and the MVP's success criterion (AE3) is unreachable through it.
2. **The JSON-LD claimed the offer existed.** `Seo.astro` put the same string
   into `Offer.url` with `availability: "https://schema.org/InStock"` — an offer
   asserted available at a destination that does not resolve.
3. **`rel="sponsored nofollow"` made it pass every R8 assertion.** The existing
   tests checked that a sponsored link *existed* and that it *contained* the
   row's `affiliate_url`. A placeholder satisfied both. And the internal-link
   check collected only `href="/…"`, so it was structurally blind to a
   *relative* href — the exact shape that broke.

Nothing caught it because the R8 tests asserted the presence of a link, never
that the link resolved. The root cause was shared: `affiliate_url` was typed
`z.string().min(1)` in the schema and checked as "a non-empty string" in the
validator, so a placeholder was indistinguishable from a real tracking URL at
every layer.

**Change:**
- `scripts/validate-data.mjs`: added `isLiveAffiliateUrl()` (absolute http/https
  only — rejects placeholders, relative paths, `mailto:`, `javascript:`) and
  `placeholderAffiliateUrl(id)`. `assertValidRows` now enforces two rules: an
  `approved` row must carry a real absolute URL, and a non-URL must be *exactly*
  its own `PLACEHOLDER-<id>` token — a placeholder copied from another row fails.
- `src/pages/[locale]/[...slug].astro`: the CTA renders as a real
  `rel="sponsored nofollow"` anchor only when the URL is live. Otherwise it is a
  non-interactive `<span>` marked `data-cta-state="enrollment-pending"`, keeping
  the existing localized enrollment disclosure. `affiliateUrl` reaches `Seo` only
  when live, so no `ItemList`/`Offer` is emitted for a nonexistent destination.
- `src/content.config.ts`: `affiliate_url` refined to "absolute URL or
  `PLACEHOLDER-` token" instead of any non-empty string.
- `scripts/build-assertions.test.mjs`: two new tests — every `href` in `dist/`
  is absolute or root-relative (closing the relative-href blind spot), and the
  CTA links only to a real URL with no `Offer` claimed for a placeholder. The two
  existing R8 tests now assert "every link that exists must be sponsored and
  must be the row's own URL" instead of "a link must exist", which is what let the
  404 through.
- `scripts/validate-data.test.mjs`: three tests for the validator rules and the
  predicate.

**Falsification:** the template was patched to restore the old behaviour
(`affiliateLive = true`) and rebuilt. Both new tests fail and only those two:

```
✖ every href in dist/ is absolute or root-relative — no page-relative destinations
✖ the affiliate CTA links only to a real URL and no Offer is claimed for a placeholder
ℹ tests 26 / ℹ pass 24 / ℹ fail 2
AssertionError: page-relative href "PLACEHOLDER-es-slack-alternativa" in dist/es/slack-alternativa/index.html
AssertionError: /en/slack-alternative/ ships the placeholder affiliate_url "PLACEHOLDER-en-slack-alternative" in its HTML
```

Restored: 26/26. The validator rule was checked the same way:

```
$ node -e "…set affiliate_enrollment='approved'…"
rejected: row 0: field "affiliate_url" must be an absolute http(s) URL when affiliate_enrollment is "approved" (got "PLACEHOLDER-en-slack-alternative")
$ node -e "…set affiliate_url='PLACEHOLDER-some-other-row'…"
rejected: row 0: field "affiliate_url" must be an absolute http(s) URL or exactly "PLACEHOLDER-en-slack-alternative" (got "PLACEHOLDER-some-other-row")
```

**Evidence:**

```
$ npm run build
10:13:16 [build] 11 page(s) built in 4.99s
10:13:16 [build] Complete!

$ npm run check
Result (15 files):
- 0 errors
- 0 warnings
- 0 hints

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0   # validate-data (was 16)
ℹ tests 26 / ℹ pass 26 / ℹ fail 0   # build assertions (was 24)
✔ every href in dist/ is absolute or root-relative — no page-relative destinations
✔ the affiliate CTA links only to a real URL and no Offer is claimed for a placeholder
ℹ tests 1 / ℹ pass 1 / ℹ fail 0     # R7 scaling gate

$ SITE_URL=https://astrfill.pages.dev npm run build && node --test scripts/build-assertions.test.mjs
ℹ tests 26 / ℹ pass 26 / ℹ fail 0

$ grep -rc 'sponsored nofollow' dist/…/index.html     # pending enrollment
none — all CTAs inert while enrollment is pending
$ grep -rl 'PLACEHOLDER' dist/                        → none

$ before → after, JSON-LD on /en/slack-alternative/
BreadcrumbList, WebPage, FAQPage, ItemList{Offer.url: "PLACEHOLDER-…", InStock}
→ BreadcrumbList, WebPage, FAQPage

$ CTA markup
<a href="PLACEHOLDER-en-slack-alternative" rel="sponsored nofollow">
→ <span class="…border-dashed…" data-cta-state="enrollment-pending">
```

`docs/deploy.md` §1 already told the operator the pending-enrollment disclosure
"means a placeholder can never pass as a live referral link". It was the
disclosure text that did that job — the link itself was still live and clickable.
Submitting an enrollment now flips the rows to real URLs and the CTA becomes a
real anchor again with no template edit; the assertions require a sponsored link
the moment a live URL exists.

**Next:** Still human-gated and unchanged — affiliate enrollment submission
(operator account and payout details), Cloudflare Pages connection, GSC
verification, and setting the real `SITE_URL` before the first deploy.
`docs/deploy.md` carries the runbook. The remaining autonomous work under R4 is
volume toward the 30–50-page first batch, gated on real `demand_monthly` values
per new row from Google Keyword Planner's free tier (KTD7).
