# Run journal

## 2026-10-04 — "Alle 1 Tool-Vergleich": the noun was fixed, the determiner in front of it was not

**Goal:** Fifth audit pass over the built output. The previous run gated the
authored prose itself; this pass read the *navigational* copy, which no gate had
looked at as language rather than as a string to reproduce.

**Finding:** `/de/` shipped this in its meta description — the description of an
**indexable** page, and the one a search engine reads to decide what the page is
about:

```
Alle 1 Tool-Vergleich auf Deutsch bei astrfill.
```

A plural determiner, the digit `1`, and a singular noun, in that order. The
previous run fixed `hubCountSuffix` for exactly this page, and it did work: the
noun is now `Vergleich` and not `Vergleiche`. What it did not reach is the word
*before* the count, which is a second, independent plural decision. `en` and `es`
carry the same shape and would have shipped it the moment their count dropped to
one — "All 1 English tool comparison", "Las 1 comparativa". No locale currently
renders it, which is why it is a latent bug in two locales and a live one in the
third.

**Why no gate caught it.** Every hub assertion rebuilt its expected string from
the same `hubDescription` / `hubCountSuffix` values the page was rendered from.
Agreement between the page and the table was the only property ever checked, so a
table and a template that are wrong *in the same way* pass. A gate that cannot
disagree with its subject reads as coverage.

**Change:**
- `src/i18n/ui.mjs`: new `hubCountLead: { one, many }` per locale, and
  `hubDescription` now takes `{lead}` instead of a hardcoded quantifier. It is
  determiner **and** count in one value rather than a word plus a separate
  `{count}`, because all three languages make the numeral itself agree: English
  and Spanish drop the digit in the singular ("The one English tool comparison",
  "La única comparativa") while German drops the determiner instead
  ("1 Tool-Vergleich", since *Vergleich* is masculine). My first attempt at this
  produced `Nur ein 1 Tool-Vergreich` — a determiner followed by the digit — which
  is why the count moved into the lead.
- `src/pages/[locale]/[...slug].astro`: fills `hubLead` from the locale table
  alongside `hubSuffix`, from the same single rule.
- `scripts/build-assertions.test.mjs`: the plural test now asserts three
  properties of the *built page* rather than one reconstruction: the plural lead
  is present exactly when `count > 1` (two-way, so neither direction passes
  silently), no determiner sits in front of the digit `1`, and the plural lead
  carries a word besides the number.

**Falsification:** each shape of the gate fails on an injected defect, and the
first version of it did not:

```
A) reintroduced the exact token that shipped — plural determiner at count 1
✖ /de/ description keeps the plural lead "Alle 1" at 1 page(s): "Alle 1 Tool-Vergleich…"
B) the intermediate "ein 1 Tool-Vergleich"
✖ /de/ description puts a determiner in front of the digit 1: "ein 1 Tool-Vergleich…"
C) plural lead reduced to a bare numeral ("3 English tool comparisons")
   first attempt: PASSED 32/32  ← the gate rebuilt the expectation from the
   same table, so a lead that *is* the count satisfied it
   after adding the word check:
✖ en hubCountLead.many carries no determiner, only a numeral: "{count}"
```

I also wrote one assertion wrong on the first pass — it demanded the plural lead
unconditionally, including at `count === 1`, where its absence is the correct
outcome. It failed on the correct build; removing it left 32/32.

**Evidence:**
```
$ npm run build
16:08:50 [build] 11 page(s) built in 2.67s
16:08:50 [build] Complete!

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0    # validate-data
ℹ tests 32 / ℹ pass 32 / ℹ fail 0    # build assertions
ℹ tests  1 / ℹ pass  1 / ℹ fail 0    # R7 scaling gate

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ dist/{locale}/index.html  meta description
/de/  1 Tool-Vergleich auf Deutsch bei astrfill.            (was "Alle 1 …")
/en/  All 3 English tool comparisons on astrfill.
/es/  Las 3 comparativas de herramientas en español de astrfill.
```

**Next:** unchanged human gates — affiliate enrollment (now with the disclosure
Kinsta requires), Cloudflare Pages, GSC verification, a real `SITE_URL` before
first deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work
is batch volume toward 30–50 pages, gated on real `demand_monthly` values from
Google Keyword Planner's free tier (KTD7), which needs a Google Ads account from
the operator.