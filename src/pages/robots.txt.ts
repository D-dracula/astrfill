import type { APIRoute } from 'astro';

/** robots.txt pointing at the sitemap index (R6, KTD8 step 3). */
export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL('https://example.com');
  const body = [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${new URL('/sitemap-index.xml', base).href}`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};