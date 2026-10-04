// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { evaluateTable, rankQualified } from './scripts/validate-data.mjs';

/**
 * Single source of truth for the site origin (U4/KTD6).
 *
 * At deploy time the operator sets the `SITE_URL` environment variable
 * (Cloudflare Pages dashboard or CI) instead of editing this file — one place,
 * so the sitemap, `robots.txt` and canonical tags can never drift apart from
 * what the post-build assertions check. The placeholder fallback keeps local
 * builds working; `scripts/build-assertions.test.mjs` fails the build if the
 * placeholder ever reaches `dist/`.
 */
export const SITE_URL = (process.env.SITE_URL ?? 'https://example.com').replace(/\/+$/, '');

/**
 * Paths whose validation flags are `indexable: false` (KTD8). They render with
 * a `noindex` meta and are excluded from the sitemap so crawl budget stays on
 * the validated pages (R1/KD7).
 *
 * Evaluated ONCE at module load (KTD3 single source of truth is the data
 * table, not the number of times we read it). The sitemap integration calls
 * its filter once per generated URL, so a per-call `loadNoindexPaths()`
 * re-parses and re-validates the entire table for every page — O(n²) in the
 * page count. Measured on the VPS, 2026-10-04: 2,000 pages took 215 s with a
 * per-call evaluation and 39 s with this memoized set (5.6x). See
 * `docs/infrastructure-research-2026-10-04.md`.
 */
function loadNoindexSet() {
  const rows = JSON.parse(readFileSync(new URL('./data/tools.json', import.meta.url), 'utf8'));
  const qualified = rankQualified(evaluateTable(rows));
  return new Set(qualified.filter((row) => !row.indexable).map((row) => `/${row.locale}/${row.slug}/`));
}

const noindexPaths = loadNoindexSet();

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'en',
    // Locales are added per batch from validation results (R2/R3): 'en', 'es'
    // and 'de' each have at least one qualified row with a verified affiliate
    // program. Astro 7 aborts the build when defaultLocale is missing.
    locales: ['en', 'es', 'de'],
    routing: {
      prefixDefaultLocale: true,
    },
  },
  integrations: [
    sitemap({
      // The sitemap is built from `site`, so page URLs already carry SITE_URL.
      filter: (page) => !noindexPaths.has(new URL(page).pathname),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});