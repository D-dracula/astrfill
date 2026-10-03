---
title: PSEO Affiliate MVP - Plan
type: feat
date: 2026-10-03
topic: pseo-affiliate-mvp
deepened: 2026-10-03
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# PSEO Affiliate MVP - Plan

## Goal Capsule

- **Objective:** Build a multilingual programmatic-SEO affiliate website (Astro) in the SaaS/tools vertical, ending this plan with a deployed sample batch of 3–5 validated pages positioned to reach the first affiliate click.
- **Authority:** The Product Contract owns scope and behavior (R-IDs, AEs). The Planning Contract owns implementation mechanism (KTDs). Units cite both and override neither.
- **Stop conditions:** Build and tests green; sample batch deployed; no launch-blocking open question remains.
- **Execution profile:** Subagent-driven execution, 4 units, automated tests on the validation and generation scripts.
- **Tail ownership:** The full first batch (30–50 pages), the 12-week publishing schedule, and monetization beyond affiliate links are deferred follow-up work.

---

## Product Contract

**Product Contract preservation:** changed: Scope Boundaries gained the full-first-batch deferral and Success Criteria bullet 1 was aligned to it — both reflect the sample-batch scope confirmed at the plan-time gate. No R-ID, Key Decision, Flow, or Acceptance Example changed.

### Summary

Ship an MVP pSEO affiliate site generated from one tools data table using the `[tool × need]` page template, starting with 30–50 validated pages in the first batch, published on free static hosting, monetized affiliate-only. Every batch passes a free demand-validation gate first, and a language enters a batch only when validation confirms demand and an accepting affiliate program exists.

### Problem Frame

The user needs an income stream where demand arrives without client acquisition — a constraint that eliminated agency, services, and product-app routes during earlier research. Programmatic SEO with affiliate monetization was the selected path: pages generated from structured data capture long-tail comparison queries, and affiliate programs pay per referred sale. Existing public references show both sides of the shape — sites with 15,000+ generated pages earning modest clicks, and small comparison matrices earning substantial revenue — so the framing risk is publishing pages nobody searches for, which the demand-validation gate exists to prevent.

### Key Decisions

- **KD1. Static Astro site over Next.js** (session-settled: user-approved — chosen over Next.js: lighter output and better pSEO economics for a content site). Governs R4, R7.
- **KD2. Affiliate pSEO as the income path** (session-settled: user-directed — chosen over agency work, client services, and app products: no client acquisition allowed). Governs R8, R9.
- **KD3. Free validation tooling only** (session-settled: user-directed — chosen over paid demand APIs such as DataForSEO: zero monthly cost before the first dollar). Governs R1.
- **KD4. Hermes authors research and content** (session-settled: user-directed — chosen over user-authored content: the user delegated all writing and research). Governs R5.
- **KD5. Multilingual targeting of profitable languages** (session-settled: user-directed — chosen over single-language launch: maximize reachable affiliate markets). Governs R2, R3.
- **KD6. Development on a VPS** (session-settled: user-directed — chosen over local-only development: the project moves to a remote host where Hermes continues the work). Governs R10.
- **KD7. Demand-validation gate before publishing** (session-settled: user-approved — chosen over publishing without validation: avoids spending crawl budget on unproven queries). Governs R1.

### Requirements

**Demand validation and languages**

- R1. Every page batch passes a free demand-validation check before publishing; a query template earns a page only when validation shows real search demand for it.
- R2. The site targets every profitable language: a language qualifies for a batch only when R1 validation confirms demand and an affiliate program accepting that language exists.
- R3. Language qualification is re-evaluated per batch, not fixed once at launch.

**Generation and content**

- R4. Pages are generated from a single tools data table through the `[tool × need]` template; the first batch is 30–50 published pages.
- R5. Hermes performs the research and writes all content for each batch — no manual authoring by the user.
- R6. Every page carries affiliate links, structured data, breadcrumbs, and internal links to hub and sibling pages.
- R7. The site structure scales from the first batch to thousands of pages without architectural rework.

**Monetization and success**

- R8. The MVP monetizes through affiliate links only — no ad networks.
- R9. The success criterion for the MVP is the first affiliate click, tracked through affiliate network reporting and Google Search Console.

**Environment**

- R10. Development and delivery happen on a VPS where Hermes continues the work, and the built site deploys to free static hosting.

### Key Flows

- F1. Batch pipeline
  - **Trigger:** A new batch of query templates is ready.
  - **Steps:** Validate demand per template (R1) → select qualifying languages (R2, R3) → generate pages from the data table (R4) → Hermes writes content (R5) → publish with SEO wiring (R6) → wait for indexing → record affiliate clicks (R9).
  - **Covered by:** R1–R9.

### Acceptance Examples

- AE1. **Template fails validation.** When a query template shows no verified demand under R1, it is excluded from the batch and no page is generated for it.
  - **Covers:** R1.
- AE2. **Language lacks a program.** When a language has search demand but no affiliate program accepting it, that language is deferred from the batch despite passing R1.
  - **Covers:** R2, R3.
- AE3. **First click recorded.** When a published batch attracts a visitor who clicks an affiliate link and the affiliate network records the click, the MVP success criterion is met.
  - **Covers:** R9.

### Success Criteria

- Sample batch of 3–5 pages live on free hosting with all R6 wiring verifiable per page; the full 30–50-page first batch is deferred per Scope Boundaries.
- At least one language passing the R1/R2 validation gate for the first batch.
- First affiliate click recorded (R9) — the MVP's definition of done.

### Scope Boundaries

**Deferred for later**

- The full first batch (30–50 pages) and its content: this plan delivers the site, the pipeline, and a sample batch of 3–5 validated pages; content volume scales as follow-up work.
- A 12-week publishing schedule (25–30 pages per week) after the first batch proves out.
- Scaling to thousands of pages and additional verticals beyond SaaS tools.
- An interactive free tool as a link/traffic asset (the challenger approach from the brainstorm).
- Ad-network monetization (AdSense) — explicitly outside the MVP per R8.

**Outside this product's identity**

- Mobile apps or non-website products.
- Client services, agency work, or any model requiring client acquisition.
- Paid validation or CMS infrastructure.

### Dependencies / Assumptions

- Assumption: affiliate programs exist that accept new, low-traffic sites in the languages validation qualifies; if none qualify, R2 defers those languages rather than blocking the MVP.
- Assumption: a VPS with Hermes access is provisioned by the user; local work continues until migration.
- Assumption: free static hosting (Cloudflare Pages or equivalent) and free validation tooling remain at zero cost.

### Outstanding Questions

- Deferred to Planning: specific affiliate network selection for languages beyond the sample batch (the sample language enrolls during U4).
- Resolved during planning: hosting provider choice (KTD6); VPS workflow details are captured in `docs/deploy.md` during U4's migration step.
- Resolve Before Planning: none.

### Sources / Research

- Prior session research: Astro vs Next.js performance benchmarks for content sites (bundle size, build time, Core Web Vitals pass rates).
- Public pSEO references: `santifer/santifer-irepair` (15,500 generated pages, selective-noindex decision layer) and `savvity/local-business-builder` (Astro page-matrix templates) — both read for structure only; neither carries a license, so no code is reused.
- Distribution data from earlier research: top-decile pages carry ~42% of clicks; validation (R1) concentrates the first batch on templates likely to earn.

---

## Planning Contract

### Key Technical Decisions

- KTD1. Scaffold on **Astro 7** (current stable 7.3.5 at planning time), not Astro 5 — Astro 5 is two majors behind and unsupported; a greenfield site pays no migration cost. Requires Node ≥ 22.12. Instantiates KD1 for R4, R7.
- KTD2. Tailwind 4 wires through the `@tailwindcss/vite` plugin; the `@astrojs/tailwind` integration is deprecated and never gained Tailwind 4 support.
- KTD3. The tools data table is a **JSON file** loaded through the content-layer `file()` loader with a Zod 4 schema imported from `astro/zod`; CSV is rejected because it needs a custom parser. Collection results are sorted explicitly because `getCollection()` order is non-deterministic. Implements R4, R7.
- KTD4. All locales use URL prefixes: i18n routing with `prefixDefaultLocale: true` and a `[locale]/[...slug]` route, mapping the `[locale × tool × need]` product directly onto file-based routing. Implements R2, R3.
- KTD5. The validation gate and generation inputs ship as a Node script tested with the built-in `node --test` runner — no test framework dependency. (session-settled: user-approved — chosen over smoke-only verification: user selected automated tests at the plan-time scope gate). Governs R1.
- KTD6. Hosting is **Cloudflare Pages** (build `npm run build`, output `dist`, `NODE_VERSION=22`), connected to the GitHub remote for push-to-deploy. Conflict call-out: Cloudflare now recommends Workers static assets for new projects; Pages is kept for its simpler git-integrated workflow and still-supported static hosting — revisit at first migration. Implements R10.
- KTD7. Demand comes from **Google Keyword Planner's free tier**, queried by Hermes (per KD4). Each row stores `demand_monthly` (integer, monthly average searches for its locale) with the source recorded, and the gate compares against two named constants: `PAGE_MIN` (initial 10 — any verified demand earns a page) and `INDEX_MIN` (initial 100 — earns indexing), tuned per batch as niche data accumulates. Governs R1.
- KTD8. The validation gate emits two flags per row: `qualified` (demand ≥ PAGE_MIN → page generated) and `indexable` (demand ≥ INDEX_MIN → indexed; otherwise the page renders with `noindex` and is excluded from the sitemap). Resolves the review's noindex contradiction in favor of the two-tier gate (coherence, feasibility) over removal (scope-guardian): it keeps KD7's crawl-budget rationale live for R7 scale, and the sample batch exercises the noindex path through fixtures. Implements R1, KD7; consumed by U3.

### High-Level Technical Design

```mermaid
flowchart TB
  D[data/tools.json rows] --> V[Validation script: PAGE_MIN/INDEX_MIN + language/program flags]
  V -->|qualified rows| C[Content collection: Zod 4 schema]
  V -->|excluded rows| X[No page generated: demand below PAGE_MIN]
  C --> G["getStaticPaths: locale × tool × need"]
  G --> P["Pages [locale]/[...slug]: SEO wiring, affiliate links, hreflang"]
  P --> N[Pages with indexable=false: noindex meta + sitemap filter exclusion]
  P --> S[sitemap-index.xml + robots.txt]
  P --> B[dist/ static output]
  B --> CF[Cloudflare Pages]
  CF --> M[Google Search Console + affiliate network reporting]
```

### Assumptions

- The GitHub remote stays canonical through the VPS migration; Cloudflare Pages git integration deploys from pushes made anywhere (local or VPS).
- Affiliate network selection happens in the content phase; templates render affiliate URLs from data rows with `rel="sponsored nofollow"` from the start (per R8).
- Node 22 is available on the dev machine and pinned for builds (`.nvmrc` locally, `NODE_VERSION=22` on Cloudflare).
- Language shortlist for the first batch is an output of the R1/R2 validation process, not a plan-time decision.

### Sequencing

U1 → U2 → U3 → U4. U2 and U3 cannot start before U1 establishes the project. U4 depends on U2 (validated rows) and U3 (page template).

### Risks

- Astro ships majors quickly (two majors in ~18 months) → pin package versions in `package.json` and upgrade deliberately; the upgrade guides in Sources are the migration anchors.
- Cloudflare Pages may be superseded by Workers static assets (KTD6) → the `dist/` output is host-portable; migration is configuration-only, not a rebuild.
- A new site may be rejected by affiliate programs → per R2, unqualifying languages defer instead of blocking; the sample language's program is enrolled during U4 step 1, while network selection for languages beyond the sample batch stays in Deferred to Planning.

### Sources / Research

- Astro 7 upgrade guide: https://docs.astro.build/en/guides/upgrade-to/v7/ — Node 22 floor, Rust compiler rejects unclosed tags, `src/fetch.ts` reserved.
- Astro 6 upgrade guide: https://docs.astro.build/en/guides/upgrade-to/v6/ — legacy content collections removed (loaders only), Zod 4 (`z.email()` replaces `z.string().email()`), `getStaticPaths()` params must be strings, no `Astro.*` inside it.
- Content collections: https://docs.astro.build/en/guides/content-collections/ — `src/content.config.ts`, `glob()`/`file()` loaders, `render(entry)` replaces `entry.render()`.
- Sitemap: https://docs.astro.build/en/guides/integrations-guide-sitemap/ — `filter()`/`serialize()`, splits at 45,000 entries, needs absolute `site`.
- i18n: https://docs.astro.build/en/guides/internationalization/ — `routing.prefixDefaultLocale` config approach over hand-rolled prefixes.
- Cloudflare deploy: https://docs.astro.build/en/guides/deploy/cloudflare/ — static builds need no adapter; vendor recommends Workers for new projects (see KTD6 conflict note).
- No built-in robots/noindex in Astro core — handled by a `robots.txt.ts` endpoint, a conditional meta tag, and sitemap `filter()`.

---

## Output Structure

```
astro.config.mjs
package.json
tsconfig.json
.nvmrc
data/
  tools.json
scripts/
  validate-data.mjs
  validate-data.test.mjs
  build-assertions.test.mjs
src/
  content.config.ts
  layouts/
    BaseLayout.astro
  pages/
    [locale]/
      [...slug].astro
    index.astro
    robots.txt.ts
  components/
    Seo.astro
    Breadcrumb.astro
    RelatedLinks.astro
  styles/
    global.css
public/
docs/
  deploy.md
  plans/
```

---

## Implementation Units

### U1. Scaffold Astro 7 project

- **Goal:** A building Astro 7 project with Tailwind 4, pinned Node 22, and the layout shell every page reuses.
- **Requirements:** Foundation for R4, R6, R10 (per KTD1, KTD2).
- **Dependencies:** None.
- **Files:** `package.json`, `astro.config.mjs`, `tsconfig.json`, `.nvmrc`, `src/layouts/BaseLayout.astro`, `src/styles/global.css`, `src/pages/index.astro`.
- **Approach:**
  1. Scaffold minimal Astro 7 (TypeScript) — no starter pages beyond a placeholder index.
  2. Wire Tailwind via the Vite plugin (per KTD2) and the base stylesheet import.
  3. Set `output: 'static'` (default), a `site` URL placeholder, and the i18n config skeleton with an empty locale list (final locales come from validation, per the Assumptions).
  4. Pin Node 22 in `.nvmrc`.
- **Patterns to follow:** Official Astro minimal template; no example code exists in this repo yet — this unit sets the conventions.
- **Test expectation: none — scaffolding only; the Verification Contract's build gate covers it.**
- **Verification:** The dev server serves the placeholder index, and a production build succeeds.

### U2. Data table, schema, and validation gate

- **Goal:** The tools data table with a Zod schema and a tested validation script that decides which rows earn pages.
- **Requirements:** R1, R2, R4 (per KD7/KD3/KD5/KTD3, KTD5). Sequences F1's validation step. Covers AE1, AE2.
- **Dependencies:** U1.
- **Files:** `data/tools.json`, `src/content.config.ts`, `scripts/validate-data.mjs`, `scripts/validate-data.test.mjs`.
- **Approach:**
  1. Source per-locale `demand_monthly` values and affiliate-program availability flags with free tooling (per KTD7), recording each value's source alongside it, then write the sample rows such that the built batch yields the 3–5-page sample across the validated locales; each row carries the minimum data points a page needs and a required `affiliate_url` (clearly-marked placeholder until U4 replaces it, per R6/R8).
  2. Define the collection in `src/content.config.ts` using the `file()` loader and a Zod 4 schema from `astro/zod`.
  3. Build `scripts/validate-data.mjs` as a pure function over the table emitting per-row `{qualified, indexable}` flags per KTD8 (PAGE_MIN/INDEX_MIN against `demand_monthly`, R1) plus the language qualification (R2).
  4. Rank qualified rows by `demand_monthly` descending; the sample batch takes the top 3–5.
  5. Test with `node --test` (per KTD5).
- **Test scenarios:**
  - Row with demand at or above INDEX_MIN → qualified and indexable.
  - Row with demand between PAGE_MIN and INDEX_MIN → qualified but not indexable (page renders with noindex).
  - Row with demand below PAGE_MIN → excluded, no page generated (Covers AE1).
  - Row with demand but its language flagged without an affiliate program → deferred (Covers AE2).
  - Row missing a required field → validation fails naming the field.
  - Empty table → explicit error rather than an empty success.
- **Verification:** `node --test` passes, and the script exits 0 against the sample table.

### U3. Page generation, SEO wiring, and indexing controls

- **Goal:** One dynamic route generating every qualified `locale × tool × need` page with full SEO wiring and the noindex/sitemap controls.
- **Requirements:** R6, R2, R3, R7 (per KTD4, KD5, KD7). Sequences F1's publish step. Covers AE1 at build level.
- **Dependencies:** U2.
- **Files:** `src/pages/[locale]/[...slug].astro`, `src/pages/robots.txt.ts`, `src/components/Seo.astro`, `src/components/Breadcrumb.astro`, `src/components/RelatedLinks.astro`, `astro.config.mjs`, `scripts/build-assertions.test.mjs`.
- **Approach:**
  1. `getStaticPaths()` loads the qualified set inside the function, returns string-only params, passes full page data via `props` (per KTD4), and also emits the locale hub route (empty slug) for each locale with qualified rows so R6's hub links resolve.
  2. The template renders per R6: structured data, breadcrumb, internal links to hub and siblings, hreflang alternates across locales, and affiliate links with `rel="sponsored nofollow"` (per R8).
  3. Indexing controls: `noindex` meta for any row whose `indexable` flag is false (per KTD8), sitemap `filter()` excluding the same URLs, and a `robots.txt.ts` endpoint referencing the sitemap index.
  4. Wire `@astrojs/sitemap` with the absolute `site` URL.
  5. Post-build assertions live in `scripts/build-assertions.test.mjs` and inspect `dist/`: URL set, noindex/sitemap behavior, hreflang alternates, hub resolution, and per-page R6 wiring (JSON-LD, breadcrumb, internal links, `rel="sponsored nofollow"`).
- **Test scenarios:**
  - Build emits a URL for every qualified row × locale, and none for excluded rows (Covers AE1).
  - A row with `indexable: false` emits the robots meta and its URL is absent from `sitemap-index.xml`.
  - Shared pages carry hreflang alternate links for each locale that serves them.
  - A locale with no qualified rows produces no route directory.
  - Every internal hub link rendered on a page resolves to a file in `dist/`.
  - `robots.txt` points at the sitemap index, and every sitemap-listed URL returns a file in `dist/`.
- **Verification:** The assertion tests pass against a fresh `dist/`, including the per-page R6 wiring checks.

### U4. Sample batch, deploy, and measurement wiring

- **Goal:** A deployed sample batch of 3–5 real pages with tracking wired so R9 becomes measurable.
- **Requirements:** R5, R8, R9, R10 (per KD4, KD2, KD6/KTD6). Completes F1's measure step. Covers AE3.
- **Dependencies:** U2, U3.
- **Files:** `data/tools.json` (final sample rows with real affiliate URLs), `docs/deploy.md`.
- **Approach:**
  1. Identify and secure enrollment in at least one affiliate program that accepts new zero-traffic sites for the batch's language; record enrollment status in `data/tools.json` as the source of the R2 availability flag, and surface zero confirmed enrollment as a launch-blocking open question (per the Goal Capsule stop conditions). Replace the U2 placeholder `affiliate_url` values with the real URLs for the top-ranked rows.
  2. Hermes researches and writes the 3–5 sample pages against the R6 structure (per R5) — real comparison content, not lorem placeholders.
  3. Connect the GitHub remote to Cloudflare Pages (build command, `dist` output, `NODE_VERSION=22`) and record the runbook in `docs/deploy.md` (per KTD6).
  4. Register the property in Google Search Console, drop the verification file under `public/`, and submit the sitemap after the first successful deploy.
  5. Migrate to the VPS (per KD6/R10): clone the repository there, run `npm test` and `npm run build` on the VPS, and record branch-protection and deploy-permission details in `docs/deploy.md`.
- **Execution note:** Content authoring is the deliverable here, not a placeholder — each page must carry its minimum data points before it counts as done.
- **Test scenarios:**
  - Each sample page renders all required data points and its affiliate link carries `rel="sponsored nofollow"` (Covers R8).
  - The GSC verification file resolves on the deployed domain.
  - The deployed sitemap index resolves and lists only the intended sample URLs.
  - A deliberate below-PAGE_MIN row added to the table produces no new URL on rebuild.
  - Zero confirmed affiliate enrollment at U4 start → launch-blocking open question raised, not a silent language deferral.
- **Verification:** The live URL serves the sample batch, GSC shows the property verified with the sitemap submitted, measurement wiring for R9 is in place, and the VPS clone passes `npm test` and `npm run build` per the migration step.

---

## Verification Contract

| Gate | Command / outcome |
|---|---|
| Validation + generation tests | `npm test` → `node --test scripts/validate-data.test.mjs` passes |
| Build (Astro 7 strict compiler) | `npm run build` succeeds and writes `dist/` |
| Post-build assertions | `build-assertions.test.mjs` passes against `dist/` (URL set, noindex, sitemap, hreflang, hub resolution, R6 wiring) |
| Scaling spot-check | Adding a qualified row to `data/tools.json` produces a new URL without template edits (R7) |
| Deploy smoke | Live domain returns 200; `/sitemap-index.xml` resolves; `robots.txt` references it |
| VPS migration | `npm test` and `npm run build` pass on the VPS clone; runbook recorded in `docs/deploy.md` |
| Measurement | GSC property verified; sitemap submitted; affiliate link structure present on live pages |

---

## Definition of Done

- R1–R3 and R5–R10 satisfied by this plan's units; R4 satisfied for the 3–5-page sample batch, its 30–50-page first-batch volume deferred per Scope Boundaries; R9 is wired for measurement — the first click itself is a post-launch success criterion, not a build gate.
- `npm test` and `npm run build` both green, with post-build assertions passing against `dist/`.
- Sample batch of 3–5 pages live on Cloudflare Pages with GSC verified and the sitemap submitted.
- `docs/deploy.md` records the runbook so the VPS continuation can repeat it.
- No abandoned-attempt code, dead scaffolding, or unused dependencies remain in the diff.
- Product Contract preservation note intact — no scope drift beyond the confirmed deferral.
