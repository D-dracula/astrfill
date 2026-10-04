# Run journal

## 2026-10-04 — a provenance claim has to be true on the page that makes it

**Goal:** Eighth audit pass. U1–U3 are done, U4 is blocked on human gates
(enrollment, Cloudflare, GSC), so the autonomous surface is again the shipped
prose. The last passes each took one class of defect: a rule asserted in a
comment, a route identity nothing owned, a hub linking a page that is never
emitted. This pass reads the R8 disclosure copy as a claim about the page it
renders on.

**Finding:** `ui.affiliateDisclosure` ended with a clause that is false on every
page shape it shipped on:

> "It never changes which tool we rank first, **and the prices and features
> above come from the sources cited at the bottom of this page**."

That clause was verified by `git log` as landing with the disclosure itself
(commit 5d8d4b9, "disclose the affiliate relationship on every page that renders
the CTA") — the fix correctly added the disclosure to the locale hubs, and
carried a product-page sentence into them. Measured against `dist/`:

```
=== per-page geometry ===
dist/en/index.html         sources_below=False  pricing_below=False
dist/es/index.html         sources_below=False  pricing_below=False
dist/de/index.html         sources_below=False  pricing_below=False
dist/en/slack-alternative  sources_below=True   pricing_below=True
...
```

Two distinct falsehoods, one per page shape:

- **Hubs (`/en/`, `/es/`, `/de/`)** render a count, a link list and a
  cross-locale nav. They render no prices, no features and no sources at all,
  while claiming both above and below. `/de/` shipped "die Preise und Funktionen
  oben stammen aus den unten aufgeführten Quellen" with zero `Preis:` occurrences
  and no `Quellen` heading outside the sentence itself.
- **Product pages** render the shortlist *below* the disclosure box — the clause
  says "above" and named nothing. `Sources` sat at byte 7983, the disclosure at
  4132.

`enrollmentPending` carried the same defect ("Prices and features above are
cited from the sources listed below") on all three locales.

This is the sharpest form of the recurring blind spot: the R8 assertion checked
`html.includes(resolve(locale).affiliateDisclosure)` — the page and the
assertion were rendered from the same string table, so agreeing with each other
was the only thing ever tested. A claim about geometry cannot be checked against
the table it was written in.

**Change:**
- `src/i18n/ui.mjs`: the positional clause splits out of `affiliateDisclosure`
  into a new `evidenceNote`, reworded to name the section it describes ("the
  prices and features in the shortlist below"). `enrollmentPending` loses its
  duplicate clause in all three locales. The JSDoc records that `evidenceNote` is
  a geometry claim and therefore renders separately.
- `src/pages/[locale]/[...slug].astro`: `data-evidence-note` renders in the
  product-page branch only, gated on `data.content` — the shortlist is the thing
  it sources.
- `scripts/build-assertions.test.mjs`: new test asserts the claim against the
  artifact. A page rendering the note must render a priced shortlist and a
  sources section *below* the note; a page rendering priced picks must state
  their source. Headings and pricing labels are built from `supportedLocales()`,
  so a fourth language is covered by construction rather than by a new literal.

**Falsification:** the first falsification attempt anchored on the wrong
occurrence of `data-affiliate-disclosure` (the file has two — product branch and
hub branch) and asserted `count(old) == 1`, which correctly refused to edit and
left the suite at 35/35 rather than producing a false green. Re-anchored on the
hub branch, putting the note back exactly where the original defect lived:

```
✖ a page that points at cited prices and features actually renders them (R5/R8)
  AssertionError: es/index.html claims its prices are cited, but renders no priced shortlist
ℹ pass 34  ℹ fail 1
```

Restored: 35/35.

**Evidence:**
```
$ npm run build
22:11:17 [build] 11 page(s) built in 3.08s
22:11:17 [build] Complete!

$ npm test
ℹ tests 21 / ℹ pass 21 / ℹ fail 0   # validate-data
ℹ tests 35 / ℹ pass 35 / ℹ fail 0   # build assertions (was 34)
  ✔ a page that points at cited prices and features actually renders them (R5/R8) (18.1ms)
ℹ tests  3 / ℹ pass  3 / ℹ fail 0   # build-in-isolation gates

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ evidence note, shipped output
dist/en/index.html                     0 occurrences   # hub
dist/de/index.html                     0 occurrences   # hub
dist/en/slack-alternative/index.html   "…in the shortlist below…"
dist/es/slack-alternativa/index.html   "…de la selección de abajo…"
dist/de/notion-alternative/index.html  "…in der Auswahl unten…"
```

**Next:** Unchanged human gates — affiliate enrollment (Typeform, then ClickUp
via PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before
first deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work
is batch volume toward 30–50 pages, gated on real `demand_monthly` values from
Google Keyword Planner's free tier (KTD7), which needs a Google Ads account from
the operator.

Fifth instance of the same pattern, and the first one where the defect was in
the **prose rather than the code**: every pass so far fixed a rule nothing
enforced. This one fixed a claim nothing verified, because the only check on it
compared the page to the string the page was built from.