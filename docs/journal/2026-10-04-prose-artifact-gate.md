# Run journal

## 2026-10-04 — the shipped prose had a typo, and the gate I wrote for it missed it first

**Goal:** Fourth audit pass over the built output. The previous run fixed the affiliate
disclosure; this pass read the page *text* rather than the markup, which nothing had
done until now.

**Finding:** `/es/cursor-alternativa/` rendered, in the "Ideal para:" line of the Zed
pick:

```
WQuem ya tiene sus propias claves de API y solo quiere el editor, sin pagar un plan de IA completo
```

`WQuem` — a capital W fused onto "Quem", sitting in the middle of a Spanish sentence on
a page whose entire purpose is being trusted. No assertion looked at prose; every gate
to date was structural (wiring, canonicals, hreflang, plurals, sources).

**Change:**
- `data/tools.json`: `WQuem` → `Quien`.
- `scripts/build-assertions.test.mjs`: new test `authored content carries no writing
  artifacts (R5)` — the first gate on the prose itself. `proseArtifacts()` flags three
  shapes of residue from writing across three locales: a word carrying more than one
  capital, a script that cannot occur on an en/es/de page, and template debris
  (`{placeholder}`, `undefined`, `NaN`, stray tags). It runs over every authored
  string (intro, pick names/pricing/best-for, FAQ, source labels, title, description)
  and again over the rendered body of each page with the JSON-LD block stripped, so
  camelCase schema keys do not trip it.

**The gate missed the token that motivated it — twice, before it worked.** Worth
recording because the pass counts alone would have hidden all three:
1. First pattern (`\b[a-zà-ÿ]+[A-ZÀ-Þ][a-zà-ÿ]*\b`) requires a lowercase prefix, so
   "WQuem" did not match. Reintroducing the typo passed 32/32.
2. Second pattern (any 2+ letter word with 2+ capitals) fired correctly on `WQuem` but
   also on `PMs`, `CRM`, `MB`, `USD`, `GB` — real content. An acronym allowlist grew
   to four rounds.
3. Settled on: 5+ letters, multi-capital, with every token from the row's own pick
   names allowed (GitHub, TypeFire, Rocket.Chat are legitimate), and a short acronym
   list for the rest. A falsification run reintroduced `WQuem` and now fails with
   `es-cursor-alternativa: multi-capital word: WQuem`.

**Falsification:**
```
restored the exact token that shipped: WQuem
✖ es-cursor-alternativa: multi-capital word: WQuem in "WQuem ya tiene sus propias claves de API…"
ℹ tests 32 / ℹ pass 31 / ℹ fail 1
```
A second injection (CJK characters + `{count}` + `NaN` into the German intro) fails on
all three shapes at once.

**Evidence:**
```
$ npm run build
14:15:48 [build] 11 page(s) built in 3.27s
14:15:48 [build] Complete!

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0    # validate-data
✔ authored content carries no writing artifacts (R5) (33.23ms)
ℹ tests 32 / ℹ pass 32 / ℹ fail 0    # build assertions (was 31)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0      # scaling gate

$ npm run check
- 0 errors / - 0 warnings / - 0 hints
```

**Next:** Unchanged human gates — affiliate enrollment (now with the disclosure Kinsta
requires), Cloudflare Pages, GSC verification, real `SITE_URL` before first deploy;
runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is batch volume
toward 30–50 pages, gated on real `demand_monthly` values from Google Keyword
Planner's free tier (KTD7), which needs a Google Ads account from the operator.