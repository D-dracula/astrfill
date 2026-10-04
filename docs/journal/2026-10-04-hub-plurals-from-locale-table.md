# Run journal

## 2026-10-04 — hub plurals come from the locale table, not an English rule

**Goal:** Second audit pass over the built output. The chrome-localization run
introduced `hubCountSuffix` because German needs "Vergleich"/"Vergleiche", which no
`+ 's'` can express — and then applied it to only half the strings it was meant for.

**Finding:** `hubCountSuffix` reached the visible count line only. The template computed
the description's `{suffix}` with a local helper `plural(hubCount, '', 's')` — an
English rule sitting in an `.astro` file — and the German and Spanish `hubDescription`
strings never referenced `{suffix}` at all, hardcoding a plural noun instead. The
shipped German hub description therefore read:

```
Alle 1 Deutsch Tool-Vergleiche auf astrfill.
```

"Alle 1" plus a plural noun, and "Deutsch" as a bare noun where German needs the
adjective ("deutschsprachige" / "auf Deutsch"). A Spanish locale dropping to one page
would have read "Las 1 comparativas". Neither case was asserted: the existing hub test
checked `hubTitle` and `hubCountLine`, and no test read the hub meta description.

**Change:**
- `src/pages/[locale]/[...slug].astro`: one `hubSuffix`, taken from
  `ui.hubCountSuffix`, feeds both `hubDescription` and `hubCountLine`. The local
  English-only `plural()` helper is gone.
- `src/i18n/ui.mjs`: German `hubTitle` → "Tool-Alternativen auf {language}, nach Belegen
  verglichen" and `hubDescription` → "Alle {count} Tool-Vergleich{suffix} auf {language}
  bei astrfill. …" (correct dative preposition, real plural); Spanish
  `hubDescription` now interpolates `{suffix}` instead of a fixed "comparativas".
- `scripts/build-assertions.test.mjs`: new test `every hub string takes its plural from
  the locale table (KD5)` — each locale's description must contain `{suffix}`, and the
  built meta description must equal the locale template filled with the real page count
  and the locale's own plural, with the count line checked under the same rule.

**Falsification:** reintroduced the hardcoded German plural and rebuilt —
`de hubDescription hardcodes its plural instead of using {suffix}`, and only that test
failed. Restored: 27/27.

**Evidence:**
```
$ npm run build
10:26:05 [build] 11 page(s) built in 5.32s
10:26:05 [build] Complete!

$ npm test
ℹ tests 19 / ℹ pass 19 / ℹ fail 0    # validate-data
✔ every hub string takes its plural from the locale table (KD5) (8.29ms)
ℹ tests 27 / ℹ pass 27 / ℹ fail 0    # build assertions (was 26)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0      # scaling gate

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ /de/ before → after
title  Deutsch Tool-Alternativen, nach Belegen verglichen
     → Tool-Alternativen auf Deutsch, nach Belegen verglichen
desc   Alle 1 Deutsch Tool-Vergleiche auf astrfill. …
     → Alle 1 Tool-Vergleich auf Deutsch bei astrfill. …
$ /es/ desc
     Las 3 comparativas de herramientas en español de astrfill.   (suffix now interpolated)
```

**Next:** Unchanged human gates — affiliate enrollment, Cloudflare Pages, GSC
verification, real `SITE_URL` before first deploy; runbook in `docs/deploy.md`. Under
R4 the remaining autonomous work is batch volume toward 30–50 pages, gated on real
`demand_monthly` values from Google Keyword Planner's free tier (KTD7).