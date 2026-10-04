import type { APIRoute } from 'astro';

/** robots.txt pointing at the sitemap index (R6, KTD8 step 3). */
export const GET: APIRoute = ({ site }) => {
  // `site` is always set by astro.config.mjs (SITE_URL / SITE_URL env var). No
  // placeholder fallback: a missing origin is a deploy configuration error.
  if (!site) {
    throw new Error('Astro.site is unset — set `site` in astro.config.mjs (or the SITE_URL env var)');
  }
  const body = [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${new URL('/sitemap-index.xml', site).href}`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};