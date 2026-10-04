# Run journal

## 2026-10-04 — localized UI chrome (KD5/R2)

**Goal:** Continue the plan. U1–U4 are implemented and the Verification Contract
gates are green, but the gates only assert *structure* — URLs, canonical,
hreflang, JSON-LD, wiring. Nothing asserted that a page rendered in the language
it declares. So this run audited `dist/` for what R2/KD5 actually promise and
fixed what did not hold.

**Finding:** editorial content was authored per row in `data/tools.json`, and
the pages were properly localized — but the template wrapping that content was
hardcoded English. A page carrying `lang="de"` rendered:

```
Home / DE / Beste Notion-Alternativen für kleine Teams
Verified demand
2,100 searches per month for this query. Source: Google Keyword Planner (free tier).
See the top pick
Enrollment pending — this referral link activates once the affiliate account is approved.
The shortlist … Pricing: … Best for: … Anytype official site
Questions / Sources / Related comparisons
```

and the locale hubs were English scaffolding: title `DE tool alternatives,
compared on evidence`, description `All 1 de tool comparison on astrfill`, nav
links reading `All DE comparisons`. The root index linked `DE` / `ES` too. R2
gates on demand + an affiliate program; it cannot know whether the chrome is
translated. So a page could qualify and index in German while reading as English
around the German content — the multilingual targeting the site exists for,
failing on the exact pages it qualified.

**Change:**
- `src/i18n/ui.mjs` (new): one `UiStrings` table per serving locale (en/es/de)
  plus `resolve()`, `missingLocales()`, `languageName()`, `formatNumber()`,
  `fill()`. JSDoc-typed rather than `.ts` so `build-assertions.test.mjs` can
  import the same table the templates render from — same convention as
  `scripts/validate-data.mjs`.
- `src/pages/[locale]/[...slug].astro`: every chrome string now renders from
  `resolve(locale)`; demand figures use `Intl.NumberFormat(locale)`; the hub
  title, description, count line and cross-locale links render in the hub's own
  language.
- `src/components/RelatedLinks.astro`: takes a localized `heading`.
- `src/pages/index.astro`: language links use endonyms (`Deutsch`, `español`).
- Three new assertions, and the enrollment-disclosure assertion now checks each
  locale's own string instead of the literal `Enrollment pending`.

**Two real bugs the new assertions caught in this run's own output**, both of
which shipped before the fix: the German plural rendered the literal `Vergleich{e}`
(the locale table and the template disagreed on the placeholder name), and the
hub-link assertion initially used the wrong label convention.

**Falsification** — each assertion injected, rebuilt, and reverted:

```
$ de shortlistHeading reverted to 'The shortlist'
✖ every serving locale has its own UI chrome (KD5/R2)   # table copied from English
✖ a non-English page ships no English UI chrome (KD5/R2)
ℹ pass 20 / ℹ fail 2

$ hub branch reverted to 'Elsewhere on astrfill' + 'All languages'
✖ each locale hub is written in its own language (KD5/R2)
  AssertionError: /de/ does not render its own hubElsewhereHeading
ℹ pass 21 / ℹ fail 1

$ German plural placeholder re-broken ('{e}' instead of '{suffix}')
✖ each locale hub is written in its own language (KD5/R2)   # unfilled {suffix}
ℹ pass 21 / ℹ fail 1

# restored
ℹ pass 22 / ℹ fail 0
```

The first attempt at the chrome assertion used a per-locale skip list and
**passed against the injected defect** — copying the English string into the
German table made it skip. Rewritten to the falsifiable direction: the page must
contain *this locale's* copy of each string, and a separate check compares each
serving locale's table against the English one. The placeholder check was added
only after falsification C survived.

**Evidence:**
```
$ npm run build
06:15:21 [build] 11 page(s) built in 2.74s
06:15:21 [build] Complete!

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0    # validate-data
✔ every serving locale has its own UI chrome (KD5/R2) (1.65ms)
✔ a non-English page ships no English UI chrome (KD5/R2) (5.13ms)
✔ each locale hub is written in its own language (KD5/R2) (6.01ms)
ℹ tests 22 / ℹ pass 22 / ℹ fail 0    # build assertions (was 19)
✔ adding a qualified row yields a new URL with no template edits (R7 scaling gate)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ dist/de/index.html (before)
All 1 de tool comparison on astrfill … All DE comparisons
$ dist/de/index.html (after)
Deutsch Tool-Alternativen, nach Belegen verglichen 1 Vergleich in dieser Sprache.
Jeder hat vor der Veröffentlichung eine geprüfte Suchanfragen-Nachfrage bestanden.
… Weitere Vergleiche auf astrfill / Alle Sprachen / Alle English-Vergleiche / Alle español-Vergleiche

$ dist/de/notion-alternative/index.html
Startseite / Deutsch / Beste Notion-Alternativen …
Verifizierte Nachfrage 2.100 Suchanfragen pro Monat für diese Abfrage.
Quelle: Google Keyword Planner (kostenlose Stufe). Top-Empfehlung ansehen
```

**Next:** unchanged human gates — affiliate enrollment submission, Cloudflare
Pages, GSC verification, real `SITE_URL` before first deploy; runbook in
`docs/deploy.md`. Under R4 the remaining autonomous work is batch volume toward
30–50 pages, which requires real `demand_monthly` per new row from Google
Keyword Planner's free tier (KTD7); free suggestion endpoints confirm a query
exists but publish no monthly volume, so new rows cannot be admitted on that
evidence without inventing numbers.