// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { evaluateTable, rankQualified } from './scripts/validate-data.mjs';

// Site URL placeholder — replaced with the real domain at deploy time (U4, KTD6).
export const SITE_URL = 'https://example.com';

/**
 * Paths whose validation flags are `indexable: false` (KTD8). They render with
 * a `noindex` meta and are excluded from the sitemap so crawl budget stays on
 * the validated pages (R1/KD7).
 */
function loadNoindexPaths() {
  const rows = JSON.parse(readFileSync(new URL('./data/tools.json', import.meta.url), 'utf8'));
  const qualified = rankQualified(evaluateTable(rows));
  return new Set(qualified.filter((row) => !row.indexable).map((row) => `/${row.locale}/${row.slug}/`));
}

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
      filter: (page) => !loadNoindexPaths().has(page.replace(SITE_URL, '')),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});