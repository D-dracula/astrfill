// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Site URL placeholder — replaced with the real domain at deploy time (U4, KTD6).
export const SITE_URL = 'https://example.com';

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'en',
    // Locales are added per batch from validation results (R2/R3). Astro 7 aborts
    // the build when defaultLocale is missing from locales, so 'en' stays as the
    // placeholder default until U2 validation confirms the batch locales.
    locales: ['en'],
    routing: {
      prefixDefaultLocale: true,
    },
  },
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
});