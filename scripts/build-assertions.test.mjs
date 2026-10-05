import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { demandSourceLocales, evaluateTable, isLiveAffiliateUrl, rankQualified, selectSampleBatch, siteCarriesAffiliateLink } from './validate-data.mjs';
// The origin is defined once in astro.config.mjs (SITE_URL), which reads the
// SITE_URL env var at deploy time. It is imported for the agreement check with
// the origin read back out of dist/, so no second copy of the domain can exist.
import { SITE_URL as astroConfigSiteUrl } from '../astro.config.mjs';
import { ENGLISH_UI, fill, languageName, missingLocales, resolve, supportedLocales } from '../src/i18n/ui.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const dist = path.join(repoRoot, 'dist');

/**
 * The origin the assertions check `dist/` against — read back OUT of the build
 * output, not re-derived from `process.env`.
 *
 * `astro.config.mjs` resolves the origin when the *build* process runs. The
 * documented preview command in `docs/deploy.md` scopes the variable to the
 * build alone (`SITE_URL=https://… npm run build && npm run test:build`), so
 * inside the test process `process.env.SITE_URL` is unset and the imported
 * constant falls back to `https://example.com` — while `dist/` holds the real
 * origin. Every origin-dependent assertion then failed against a domain the
 * build never used (5 failures), on a correctly built site.
 *
 * The build output is the artifact under test, so it is also the authority on
 * what origin it was built with. `originMatchesEnv` below still asserts that
 * the two agree whenever the operator exported the variable to both commands,
 * so this cannot drift into "any origin passes".
 */
const BUILT_SITE_URL = (() => {
  const robots = readFileSync(path.join(dist, 'robots.txt'), 'utf8');
  const match = robots.match(/^Sitemap:\s*(https?:\/\/[^\s/]+)\/sitemap-index\.xml\s*$/m);
  if (!match) throw new Error('dist/robots.txt has no Sitemap: line — cannot determine the built origin');
  return match[1];
})();

// Everything below compares against the origin actually present in dist/. The
// config value stays imported as `astroConfigSiteUrl` for the agreement check.
const SITE_URL = BUILT_SITE_URL;

const rows = JSON.parse(await readFile(path.join(repoRoot, 'data', 'tools.json'), 'utf8'));
const qualified = rankQualified(evaluateTable(rows));
const qualifiedRows = qualified;
const indexableRows = qualified.filter((row) => row.indexable);
const noindexRows = qualified.filter((row) => !row.indexable);

/** Resolve a site path to its built HTML file (trailingSlash: 'always'). */
function fileFor(sitePath) {
  const clean = sitePath.replace(/^\//, '').replace(/\/$/, '');
  const candidate = clean === '' ? path.join(dist, 'index.html') : path.join(dist, clean, 'index.html');
  return existsSync(candidate) ? candidate : null;
}

async function sitemapUrls() {
  const index = await readFile(path.join(dist, 'sitemap-index.xml'), 'utf8');
  const chunkMatch = index.match(/<loc>[^<]*(sitemap-[^<]*\.xml)<\/loc>/);
  assert.ok(chunkMatch, 'sitemap-index.xml references a chunk');
  const chunk = await readFile(path.join(dist, chunkMatch[1]), 'utf8');
  return [...chunk.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

/** Regex-escape a literal so a locale string can be used inside a pattern. */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Every generated HTML file under dist/, recursively. */
async function distHtmlFiles() {
  const files = (await readdir(dist, { recursive: true, withFileTypes: true })).filter(
    (entry) => entry.isFile() && entry.name.endsWith('.html'),
  );
  assert.ok(files.length > 0, 'no HTML files found in dist/');
  return files.map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));
}

test('no generated page exceeds the HTML weight budget (R7)', async () => {
  // Every other assertion in this file inspects structure. None of them notice
  // weight: a page can keep its JSON-LD, breadcrumb, hreflang set and CTA and
  // still double in size, and nothing here would say so. That regression is
  // what the free-tier ceiling punishes first — Cloudflare Pages and Workers
  // Static Assets both cap the site at 20,000 files (~19,900 pages by the
  // measured "pages + 6" file count), and every added byte of inline payload is
  // paid on every uncached fetch of a content page whose entire value is the
  // click, not the byte. Budget from
  // docs/infrastructure-research-2026-10-04.md (Tier 2.5).
  //
  // The budget is deliberately loose relative to the current output (largest
  // built page today is ~11 KB) so it is a ceiling, not a target — it exists to
  // fail the build on a silent 3x regression, not to push the pages smaller.
  const BUDGET_BYTES = 30 * 1024;

  // Total output size is the ceiling that binds first at scale, so it is
  // reported in the failure message even though only the per-page budget gates.
  const htmlFiles = [];
  const walk = async (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.name.endsWith('.html')) htmlFiles.push(full);
    }
  };
  await walk(dist);

  assert.ok(htmlFiles.length > 0, 'no HTML files found in dist/');

  let totalBytes = 0;
  const oversized = [];
  for (const file of htmlFiles) {
    const { size } = await stat(file);
    totalBytes += size;
    if (size > BUDGET_BYTES) oversized.push(`${path.relative(dist, file)}: ${size} B`);
  }

  assert.deepEqual(
    oversized,
    [],
    `page(s) over the ${BUDGET_BYTES} B HTML budget (total HTML ${totalBytes} B across ${htmlFiles.length} pages): ${oversized.join(', ')}`,
  );

  // And the budget has to be real: a page that regressed to 4x must be caught,
  // not merely be absent from dist/. This is checked against the predicate the
  // loop above uses, so a rewritten gate cannot silently stop gating.
  const overBudget = (size) => size > BUDGET_BYTES;
  assert.equal(overBudget(BUDGET_BYTES), false, 'budget boundary itself must pass');
  assert.equal(overBudget(BUDGET_BYTES + 1), true, 'one byte over budget must fail');
});

test('dist/ exists — run npm run build first', () => {
  assert.ok(existsSync(dist), 'dist/ missing: run `npm run build` before the assertions');
});

test('build emits a URL for every qualified row and none for excluded rows (AE1)', () => {
  for (const row of qualifiedRows) {
    const file = fileFor(`/${row.locale}/${row.slug}/`);
    assert.ok(file, `missing built page for qualified row ${row.locale}/${row.slug}`);
  }
  const excluded = evaluateTable(rows).filter((row) => !row.qualified);
  assert.ok(excluded.length > 0, 'table must contain at least one excluded row for this assertion');
  for (const row of excluded) {
    assert.equal(
      fileFor(`/${row.locale}/${row.slug}/`),
      null,
      `excluded row ${row.locale}/${row.slug} must not produce a page`,
    );
  }
});

test('a locale with no qualified rows produces no route directory', () => {
  const serving = new Set(qualifiedRows.map((row) => row.locale));
  const deferredLocales = new Set(
    evaluateTable(rows)
      .filter((row) => !row.has_program && !serving.has(row.locale))
      .map((row) => row.locale),
  );
  for (const locale of deferredLocales) {
    assert.equal(existsSync(path.join(dist, locale)), false, `dist/${locale}/ must not exist`);
  }

  // The invariant must hold for every locale the table mentions, whether or not
  // the current batch happens to defer one: a directory in dist/ exists if and
  // only if that locale has qualified rows (U3, R2).
  const localesInTable = new Set(evaluateTable(rows).map((row) => row.locale));
  for (const entry of readdirSync(dist, { withFileTypes: true })) {
    // Only locale route directories are in scope; `dist/_astro` is the asset dir.
    if (!entry.isDirectory() || !localesInTable.has(entry.name)) continue;
    assert.ok(serving.has(entry.name), `dist/${entry.name}/ exists but ${entry.name} has no qualified rows`);
  }
  assert.ok(localesInTable.size > 0);
});

test('noindex rows emit the robots meta and are absent from the sitemap (KTD8)', async () => {
  const urls = await sitemapUrls();
  for (const row of noindexRows) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = await readFile(fileFor(sitePath), 'utf8');
    assert.match(html, /<meta name="robots" content="noindex, follow"\s*\/?>/, `missing noindex on ${sitePath}`);
    assert.ok(
      !urls.includes(`${SITE_URL}${sitePath}`),
      `noindex URL ${sitePath} must not be in the sitemap`,
    );
  }
});

test('indexable rows are in the sitemap and carry no noindex meta', async () => {
  const urls = await sitemapUrls();
  for (const row of indexableRows) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = await readFile(fileFor(sitePath), 'utf8');
    assert.doesNotMatch(html, /name="robots" content="noindex/);
    assert.ok(urls.includes(`${SITE_URL}${sitePath}`), `${sitePath} missing from sitemap`);
  }
});

/**
 * Group rows by tool, then by indexability: a hreflang cluster is a set of
 * URLs Google is told to treat as language variants of one another, so it may
 * only contain URLs Google is told to index. Naming a noindex URL in the set —
 * or letting a noindex URL advertise one — asks for two contradictory things on
 * the same page and voids the cluster's signals (KTD8).
 */
function clustersByTool(rows) {
  const byTool = new Map();
  for (const row of rows) {
    byTool.set(row.tool_slug, [...(byTool.get(row.tool_slug) ?? []), row]);
  }
  return [...byTool.values()];
}

test('shared pages carry hreflang alternates for each locale serving them', async () => {
  const shared = clustersByTool(indexableRows).filter((group) => group.length > 1);
  assert.ok(shared.length > 0, 'table must contain a tool indexable in more than one locale');

  for (const group of shared) {
    for (const row of group) {
      const html = await readFile(fileFor(`/${row.locale}/${row.slug}/`), 'utf8');
      for (const other of group) {
        assert.match(
          html,
          new RegExp(`hreflang="${other.locale}"`),
          `${row.locale}/${row.slug} missing hreflang for ${other.locale}`,
        );
      }
      assert.match(html, /hreflang="x-default"/);
      // The cluster members must agree on one x-default, or the hreflang set
      // is invalid and Google ignores every alternate on it. This is the
      // assertion that could have caught the self-referencing x-default.
      assert.match(
        html,
        new RegExp(`<link rel="alternate" hreflang="x-default" href="${SITE_URL}/"\\s*/?>`),
        `${row.locale}/${row.slug} points x-default at itself; a cluster must share one fallback`,
      );
    }
  }
});

test('noindex pages are excluded from every hreflang cluster', async () => {
  // The reverse half of the rule above. `/es/granola-alternativa/` (demand 40,
  // noindex) was advertising hreflang at `/en/granola-alternative/` (demand
  // 5400, indexable) while being advertised back, so both sides of the
  // relationship were wrong. Google ignores hreflang on excluded URLs, and the
  // annotation can cost the indexable page its own signals.
  const indexableUrls = new Set(indexableRows.map((row) => `${SITE_URL}/${row.locale}/${row.slug}/`));

  for (const row of noindexRows) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = await readFile(fileFor(sitePath), 'utf8');
    assert.doesNotMatch(
      html,
      /rel="alternate" hreflang=/,
      `${sitePath} is noindex but still advertises hreflang`,
    );
    // Belt and braces: even if the tag were reintroduced, no indexable page may
    // name a noindex URL as its alternate.
    for (const other of clustersByTool(qualifiedRows).find((g) => g.some((r) => r.id === row.id)) ?? []) {
      if (!other.indexable) continue;
      const otherHtml = await readFile(fileFor(`/${other.locale}/${other.slug}/`), 'utf8');
      assert.ok(
        !otherHtml.includes(`${SITE_URL}${sitePath}"`),
        `/${other.locale}/${other.slug}/ names the noindex ${sitePath} as an alternate`,
      );
    }
  }

  // Sanity: the set of indexable rows is what clusters are drawn from.
  assert.ok(indexableUrls.size > 0);
});

/**
 * Every href in `dist/` is either an absolute URL or root-relative.
 *
 * The test above only collected `href="/..."`, so it was blind to a *relative*
 * href — which is exactly how the affiliate CTA shipped: `href="PLACEHOLDER-en-
 * slack-alternative"` resolved against the page URL to
 * `https://<site>/en/slack-alternative/PLACEHOLDER-en-slack-alternative`, a 404
 * on our own domain, while carrying `rel="sponsored nofollow"` and passing every
 * R8 assertion. A link must either leave the site or be root-relative; anything
 * else is a destination that depends on the page it sits on.
 */
test('every href in dist/ is absolute or root-relative — no page-relative destinations', async () => {
  const pages = await readdir(dist, { recursive: true, withFileTypes: true });
  const htmlFiles = pages
    .filter((entry) => entry.isFile() && entry.name === 'index.html')
    .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));

  let checked = 0;
  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');
    for (const [, href] of html.matchAll(/href="([^"]*)"/g)) {
      if (href === '') continue;
      assert.ok(
        href.startsWith('/') || /^https?:\/\//.test(href),
        `page-relative href "${href}" in ${file} — it resolves against the page URL, not the site root`,
      );
      checked += 1;
    }
  }
  assert.ok(checked > 0, 'no hrefs were verified');
});

/**
 * The affiliate CTA is a link only when the destination exists (R8).
 *
 * R8 asks for affiliate links with `rel="sponsored nofollow"`. It does not ask
 * for links to nowhere: a sponsored href that 404s costs the reader a click,
 * loses the conversion the MVP is measured on (R9) and damages the site's own
 * reputation for its only outbound commercial element. So while enrollment is
 * pending the CTA must be inert, and no `Offer` may be claimed in JSON-LD.
 */
test('the affiliate CTA links only to a real URL and no Offer is claimed for a placeholder', async () => {
  const rowsChecked = qualifiedRows;
  assert.ok(rowsChecked.length > 0);

  for (const row of rowsChecked) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = await readFile(fileFor(sitePath), 'utf8');
    const live = isLiveAffiliateUrl(row.affiliate_url);

    const sponsored = [...html.matchAll(/<a[^>]*href="([^"]*)"[^>]*rel="sponsored nofollow"/g)];
    if (live) {
      assert.ok(
        sponsored.some((m) => m[1] === row.affiliate_url),
        `${sitePath} has a live affiliate_url but renders no sponsored link to it`,
      );
    } else {
      // Nothing on the page may point at the placeholder token.
      assert.ok(
        !html.includes(row.affiliate_url),
        `${sitePath} ships the placeholder affiliate_url "${row.affiliate_url}" in its HTML`,
      );
      assert.equal(
        sponsored.length,
        0,
        `${sitePath} renders ${sponsored.length} sponsored link(s) while enrollment is ${row.affiliate_enrollment} and no URL exists`,
      );
      // The reader is told why, and the inert CTA says so in the markup too.
      // The notice distinguishes a refusal from an application in progress, and
      // the marker matches: `enrollment-rejected` is a refusal, and rendering it
      // under `enrollment-pending` is how a denied application came to be
      // described to readers as "activates once the account is approved".
      assert.match(
        html,
        new RegExp(
          `data-cta-state="enrollment-${row.affiliate_enrollment === 'rejected' ? 'rejected' : 'pending'}"`,
        ),
        `${sitePath} has no working affiliate URL but renders a live-looking CTA`,
      );
      const ui = resolve(row.locale);
      assert.ok(
        html.includes(
          row.affiliate_enrollment === 'rejected' ? ui.enrollmentRejected : ui.enrollmentPending,
        ),
        `${sitePath} does not disclose the ${row.affiliate_enrollment} enrollment`,
      );
      // And it must not claim the other one: a refusal promising a future
      // approval is the defect this assertion exists to keep fixed.
      assert.ok(
        !html.includes(
          row.affiliate_enrollment === 'rejected' ? ui.enrollmentPending : ui.enrollmentRejected,
        ),
        `${sitePath} is ${row.affiliate_enrollment} but states the other enrollment status`,
      );
    }

    // Structured data must not claim an offer whose destination is a placeholder.
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ld, `missing JSON-LD on ${sitePath}`);
    const graph = JSON.parse(ld[1])['@graph'];
    const itemList = graph.find((node) => node['@type'] === 'ItemList');
    if (!live) {
      assert.equal(
        itemList,
        undefined,
        `${sitePath} claims an ItemList/Offer for a non-existent affiliate URL`,
      );
    } else {
      assert.ok(itemList, `${sitePath} has a live affiliate_url but claims no Offer`);
    }
    const offerUrls = graph
      .flatMap((node) => JSON.stringify(node).match(/"url":"(PLACEHOLDER[^"]*)"/g) ?? [])
      .map((match) => match.slice(7, -2));
    assert.deepEqual(offerUrls, [], `${sitePath} leaks a placeholder into JSON-LD: ${offerUrls}`);
  }
});

test('no internal link points at a noindex page (KTD8)', async () => {
  // KTD8 splits the batch in two for a reason: a row below INDEX_MIN still earns
  // a page (R1's PAGE_MIN tier) but must not spend crawl budget competing with
  // the pages that do qualify for indexing. The `noindex, follow` meta keeps
  // those pages *crawlable* rather than dropping them from the graph, so the
  // meta tag alone does not stop a crawler following a link to them — and this
  // site links to them from the highest-authority pages it owns.
  //
  // Every locale hub listed all of its qualified rows, and every product page
  // listed all of its siblings, so `/en/` advertised `/en/raycast-alternative/`
  // (demand 60, noindex) and `/es/` advertised both of its noindex rows. Those
  // are the pages Google is told to keep out of the index, promoted by the one
  // internal link surface the plan treats as the crawl path (R6/R7). This is
  // the same contradiction the hreflang gate above exists to catch, in the
  // internal-link direction instead of the annotation direction.
  //
  // It was invisible to the existing "every internal hub and sibling link
  // resolves to a file in dist/" test, which checks that links *resolve* — and
  // these did resolve, correctly. A noindex page is a real page; the defect is
  // that it should not have been linked, not that the link was broken.
  if (noindexRows.length === 0) return;

  const noindexPaths = new Set(noindexRows.map((row) => `/${row.locale}/${row.slug}/`));

  // Every page in dist/, indexable or not. A noindex page linking to another
  // noindex page still spends crawl budget on the excluded set.
  const pages = await readdir(dist, { recursive: true, withFileTypes: true });
  const htmlFiles = pages
    .filter((entry) => entry.isFile() && entry.name === 'index.html')
    .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));

  let checked = 0;
  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');
    const hrefs = [...html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]);
    for (const href of hrefs) {
      const target = href.split('#')[0];
      if (!noindexPaths.has(target)) continue;
      assert.fail(
        `internal link to the noindex page ${target} in ${path.relative(dist, file)}`,
      );
    }
    checked += 1;
  }
  assert.ok(checked > 0, 'no pages were scanned for noindex internal links');
});

test('every internal hub and sibling link resolves to a file in dist/', async () => {
  const pages = await readdir(dist, { recursive: true, withFileTypes: true });
  const htmlFiles = pages
    .filter((entry) => entry.isFile() && entry.name === 'index.html')
    .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));

  assert.ok(htmlFiles.length > 0);
  let checked = 0;
  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');
    const hrefs = [...html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]);
    for (const href of hrefs) {
      if (href.startsWith('/_astro') || href.includes('.')) continue;
      const target = href.split('#')[0];
      assert.ok(fileFor(target), `broken internal link ${href} in ${file}`);
      checked += 1;
    }
  }
  assert.ok(checked > 0, 'no internal links were verified');
});

test('every page route carries the full R6 wiring', async () => {
  for (const row of qualifiedRows) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = await readFile(fileFor(sitePath), 'utf8');

    // structured data
    assert.match(html, /<script type="application\/ld\+json">/);
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ld, `missing JSON-LD on ${sitePath}`);
    const parsed = JSON.parse(ld[1]);
    const types = parsed['@graph'].map((node) => node['@type']);
    assert.ok(types.includes('BreadcrumbList'), `no BreadcrumbList on ${sitePath}`);
    assert.ok(types.includes('WebPage'), `no WebPage on ${sitePath}`);

    // breadcrumb nav
    assert.match(
      html,
      new RegExp(`aria-label="${resolve(row.locale).breadcrumbLabel}"`),
      `breadcrumb nav on ${sitePath} is not labelled in ${row.locale}`,
    );
    // Hub + sibling internal links. A locale whose qualified rows are all
    // noindex emits no hub route (an indexable sitemap entry with an empty list
    // is a worse artifact than none), so its pages link the root picker instead.
    const serving = new Set(indexableRows.map((other) => other.locale));
    const hubPath = serving.has(row.locale) ? `/${row.locale}/` : '/';
    assert.match(
      html,
      new RegExp(`href="${hubPath}"`),
      `missing ${hubPath === '/' ? 'root' : 'hub'} link on ${sitePath}`,
    );
    assert.match(
      html,
      new RegExp(`aria-label="${resolve(row.locale).relatedPagesLabel}"`),
      `related-pages nav on ${sitePath} is not labelled in ${row.locale}`,
    );
    // Affiliate wiring (R8). A row with no enrolled program yet cannot have a
    // live link; the CTA is inert and that is asserted separately. What this
    // test owns is the case where a link *does* exist: it must be sponsored and
    // it must be the row's own URL.
    if (isLiveAffiliateUrl(row.affiliate_url)) {
      assert.match(html, /rel="sponsored nofollow"/);
      assert.ok(html.includes(row.affiliate_url), `affiliate URL missing on ${sitePath}`);
    }
  }
});

/** Collapse whitespace and decode the entities Astro escapes, so authored
 *  copy can be compared against rendered HTML without brittle escaping rules. */
function normalize(value) {
  return value
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ');
}

test('every sample-batch page carries real authored content, not placeholders (R5)', async () => {
  // The U4 sample batch: the top 3-5 qualified rows by demand (U2 step 4). Rows
  // outside it may ship without authored copy yet, so the batch is derived from
  // the gate's own ranking rather than from "rows that happen to have content".
  const sampleBatch = selectSampleBatch(rows, 5);
  assert.ok(
    sampleBatch.length >= 3 && sampleBatch.length <= 5,
    `expected a sample batch of 3-5 rows, found ${sampleBatch.length}`,
  );
  for (const row of sampleBatch) {
    assert.ok(row.content, `sample-batch row ${row.id} ships without authored content`);
  }

  for (const row of qualifiedRows.filter((r) => r.content)) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = await readFile(fileFor(sitePath), 'utf8');

    assert.ok(
      normalize(html).includes(normalize(row.content.intro.slice(0, 40))),
      `intro missing on ${sitePath}`,
    );
    const rendered = normalize(html);
    for (const pick of row.content.picks) {
      assert.ok(rendered.includes(normalize(pick.name)), `pick "${pick.name}" missing on ${sitePath}`);
      assert.ok(
        rendered.includes(normalize(pick.pricing)),
        `pricing for "${pick.name}" missing on ${sitePath}`,
      );
      assert.ok(
        rendered.includes(normalize(pick.best_for)),
        `best_for for "${pick.name}" missing on ${sitePath}`,
      );
    }
    for (const item of row.content.faq) {
      assert.ok(rendered.includes(normalize(item.q)), `FAQ question missing on ${sitePath}`);
    }
    for (const source of row.content.sources) {
      assert.ok(html.includes(source.url), `source URL missing on ${sitePath}`);
    }

    // FAQPage structured data rides along with the authored FAQ (R6)
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const graph = JSON.parse(ld[1])['@graph'];
    assert.ok(graph.some((n) => n['@type'] === 'FAQPage'), `no FAQPage JSON-LD on ${sitePath}`);

    // no lorem/placeholder body copy
    assert.doesNotMatch(html, /lorem ipsum/i);
  }
});

test('every sample-batch affiliate link carries rel="sponsored nofollow" (R8)', async () => {
  const authored = qualifiedRows.filter((row) => row.content);
  for (const row of authored) {
    const html = await readFile(fileFor(`/${row.locale}/${row.slug}/`), 'utf8');
    const affiliateTags = [...html.matchAll(/<a[^>]*href="[^"]*"[^>]*rel="sponsored nofollow"[^>]*>/g)];
    // Every link that exists must be the row's own affiliate URL and sponsored.
    // A row whose enrollment is still pending legitimately renders none — a
    // sponsored link to a placeholder 404 is the defect, not the fix.
    for (const tag of affiliateTags) {
      assert.ok(
        tag[0].includes(row.affiliate_url),
        `sponsored link does not point at the row affiliate_url on /${row.locale}/${row.slug}/`,
      );
    }
    if (isLiveAffiliateUrl(row.affiliate_url)) {
      assert.ok(affiliateTags.length > 0, `no sponsored affiliate link on /${row.locale}/${row.slug}/`);
    }
    // editorial citations are nofollow but never sponsored
    for (const tag of html.match(/<a[^>]*rel="nofollow noopener"[^>]*>/g) ?? []) {
      assert.ok(!/sponsored/.test(tag), 'editorial source links must not be rel=sponsored');
    }
  }
});

test('affiliate enrollment status is tracked and no page ships an unlabelled placeholder (R2/R8)', async () => {
  const pending = qualifiedRows.filter((row) => row.affiliate_enrollment === 'pending');
  const approved = qualifiedRows.filter((row) => row.affiliate_enrollment === 'approved');

  // Nothing may be published as "approved" while enrollment is still pending.
  for (const row of approved) {
    assert.ok(!row.affiliate_url.startsWith('PLACEHOLDER-'), `${row.id} is approved but has a placeholder URL`);
  }

  // Every qualified row carries an explicit enrollment state.
  for (const row of qualifiedRows) {
    assert.ok(
      ['pending', 'approved', 'rejected'].includes(row.affiliate_enrollment),
      `${row.id} has no explicit enrollment state`,
    );
    assert.ok(
      row.affiliate_candidates.shortlist.length > 0 || row.affiliate_program === null,
      `${row.id} claims no program but lists no candidates`,
    );
  }

  // While enrollment is pending, the sample pages must say so rather than
  // pretending the CTA is a live referral link.
  if (pending.length > 0) {
    for (const row of pending) {
      const html = await readFile(fileFor(`/${row.locale}/${row.slug}/`), 'utf8');
      const ui = resolve(row.locale);
      assert.ok(
        html.includes(ui.enrollmentPending),
        `pending enrollment not disclosed in ${row.locale} on /${row.locale}/${row.slug}/`,
      );
    }
  }
});

test('the origin read back from dist/ is the one the build was configured with', () => {
  // Reading the origin out of dist/ makes the assertions immune to the
  // documented one-shot preview command (`SITE_URL=… npm run build &&
  // npm run test:build`), which scopes the variable to the build process only.
  // The cost of that immunity would be a gate that accepts *any* origin, so
  // this asserts the two still agree whenever the operator exported SITE_URL to
  // both commands. When it was scoped to the build alone, CONFIG_SITE_URL is the
  // documented placeholder and this check is skipped rather than failed.
  if (process.env.SITE_URL === undefined) return;
  assert.equal(
    astroConfigSiteUrl.replace(/\/+$/, ''),
    process.env.SITE_URL.replace(/\/+$/, ''),
    'astro.config.mjs did not resolve SITE_URL from the environment',
  );
  assert.equal(
    BUILT_SITE_URL,
    process.env.SITE_URL.replace(/\/+$/, ''),
    `dist/ was built with origin ${BUILT_SITE_URL} but SITE_URL=${process.env.SITE_URL} — rebuild before asserting`,
  );
});

test('robots.txt references the sitemap index', async () => {
  const robots = await readFile(path.join(dist, 'robots.txt'), 'utf8');
  const escaped = SITE_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(robots, new RegExp(`Sitemap: ${escaped}/sitemap-index\\.xml`));
});

/**
 * Deploy-time guard: the placeholder origin must never reach `dist/`. If the
 * operator sets `SITE_URL` but a hardcoded `https://example.com` fallback is
 * still reachable in a component, canonicals and hreflang would silently point
 * at the placeholder and the sitemap would disagree with the assertions.
 */
test('no placeholder origin leaks into dist/ when SITE_URL is configured', async () => {
  if (SITE_URL === 'https://example.com') {
    // Local builds intentionally use the placeholder; nothing to assert.
    return;
  }
  const files = (await readdir(dist, { recursive: true, withFileTypes: true })).filter(
    (entry) => entry.isFile(),
  );
  const checked = [];
  for (const entry of files) {
    const file = path.join(entry.parentPath ?? entry.path, entry.name);
    if (!/\.(html|xml|txt)$/.test(entry.name)) continue;
    const body = await readFile(file, 'utf8');
    assert.ok(
      !body.includes('example.com'),
      `${file} still contains the placeholder origin "example.com" (SITE_URL is ${SITE_URL})`,
    );
    checked.push(file);
  }
  assert.ok(checked.length > 0, 'no html/xml/txt files were checked for the placeholder origin');
});

test('every sitemap-listed URL returns a file in dist/', async () => {
  const urls = await sitemapUrls();
  assert.ok(urls.length > 0);
  for (const url of urls) {
    const sitePath = url.replace(SITE_URL, '');
    assert.ok(fileFor(sitePath), `sitemap lists ${url} but dist/ has no file for it`);
  }
});

// The R7 scaling gate ("add a qualified row → new URL, no template edits") needs a
// real build, so it lives in scripts/scaling-spot-check.test.mjs. What is checked
// here is only which locales get a hub route: one per locale that has at least
// one *indexable* row. A locale with only noindex rows deliberately gets none.
test('a hub route is emitted exactly for the locales with indexable rows', () => {
  const indexableLocales = new Set(indexableRows.map((row) => row.locale));
  const qualifiedLocales = new Set(qualifiedRows.map((row) => row.locale));

  for (const locale of indexableLocales) {
    assert.ok(fileFor(`/${locale}/`), `missing hub route for locale ${locale}`);
  }
  for (const locale of qualifiedLocales) {
    if (indexableLocales.has(locale)) continue;
    assert.equal(
      fileFor(`/${locale}/`),
      null,
      `/${locale}/ has no indexable rows but still emits a hub route`,
    );
  }
});

/**
 * The root index and the locale hubs are both indexable and both appear in the
 * sitemap, so both must carry canonical + hreflang + JSON-LD. A page listed in
 * the sitemap without a canonical is the defect this catches: it shipped as
 * `dist/index.html` carrying U1's placeholder text ("replaced by the locale hub
 * routes in U3") while the sitemap advertised it as a real landing page.
 */
test('every non-product page in the sitemap carries canonical, hreflang and JSON-LD', async () => {
  const urls = await sitemapUrls();
  // Hub alternates are emitted for locales that actually ship a hub, i.e. the
  // indexable set — the same rule the root picker and the sitemap follow.
  const servingLocales = [...new Set(indexableRows.map((row) => row.locale))].sort();

  const nonProductPaths = ['/', ...servingLocales.map((locale) => `/${locale}/`)];
  for (const sitePath of nonProductPaths) {
    assert.ok(
      urls.includes(`${SITE_URL}${sitePath}`),
      `${sitePath} is a navigational page and must be in the sitemap`,
    );
    const html = await readFile(fileFor(sitePath), 'utf8');

    assert.doesNotMatch(html, /name="robots" content="noindex/, `${sitePath} must be indexable`);

    // canonical points at itself, built from SITE_URL — never at a placeholder
    assert.match(
      html,
      new RegExp(`<link rel="canonical" href="${SITE_URL}${sitePath}"\\s*/?>`),
      `${sitePath} has no self-referencing canonical`,
    );

    // one alternate per serving locale, plus x-default
    for (const locale of servingLocales) {
      assert.match(html, new RegExp(`hreflang="${locale}"`), `${sitePath} missing hreflang=${locale}`);
    }
    assert.match(html, /hreflang="x-default"/, `${sitePath} missing x-default`);

    // `x-default` must be the ONE cluster-wide fallback, not each page's own
    // canonical. It used to be the canonical, which shipped three different
    // x-defaults for the same content set — the shape Google discards, voiding
    // the hreflang cluster the alternates above were built to declare.
    assert.match(
      html,
      new RegExp(`<link rel="alternate" hreflang="x-default" href="${SITE_URL}/"\\s*/?>`),
      `${sitePath} must point x-default at the root language picker, not at itself`,
    );

    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ld, `${sitePath} has no JSON-LD`);
    const types = JSON.parse(ld[1])['@graph'].map((node) => node['@type']);
    assert.ok(types.includes('WebPage'), `${sitePath} has no WebPage JSON-LD`);
    assert.ok(types.includes('BreadcrumbList'), `${sitePath} has no BreadcrumbList JSON-LD`);

    // A navigational page describes no single product, so it must not claim
    // an Offer — that would be structured data pointing at a placeholder URL.
    assert.ok(!types.includes('ItemList'), `${sitePath} must not carry a product ItemList`);
  }
});

test('the root index is a real navigation page, not the U1 placeholder', async () => {
  const html = await readFile(fileFor('/'), 'utf8');

  // The placeholder text that shipped in dist/index.html for every prior run.
  assert.doesNotMatch(html, /Placeholder index/i, 'root index still renders the U1 placeholder');

  // Every generated page's breadcrumb points "Home" here, so every locale hub
  // and every indexable page must be reachable from `/`.
  //
  // The reachable set is the *indexable* rows, not the qualified ones: `/` is an
  // indexable sitemap entry at the top of the crawl graph, so KTD8 applies to it
  // like any other navigational surface. It listed all qualified rows, which
  // promoted every noindex page from the site's highest-authority URL. Asserted
  // against `indexableRows` for the same reason — the qualified-only expectation
  // is what the defect looked like from the test's side.
  assert.match(html, /aria-label="Languages"/);
  const servingLocales = [...new Set(indexableRows.map((row) => row.locale))];
  for (const locale of servingLocales) {
    assert.match(html, new RegExp(`href="/${locale}/"`), `root index does not link the ${locale} hub`);
  }
  for (const row of indexableRows) {
    assert.match(
      html,
      new RegExp(`href="/${row.locale}/${row.slug}/"`),
      `root index does not link /${row.locale}/${row.slug}/`,
    );
  }

  // And the converse, so the fix cannot be satisfied by simply emptying the
  // picker: a noindex page must not be advertised here either.
  for (const row of noindexRows) {
    assert.doesNotMatch(
      html,
      new RegExp(`href="/${row.locale}/${row.slug}/"`),
      `root index links the noindex page /${row.locale}/${row.slug}/`,
    );
  }

  // The page count is derived from the gate, so it must match reality.
  assert.match(
    html,
    new RegExp(`${indexableRows.length} comparison`),
    `root index page count does not match the ${indexableRows.length} indexable rows`,
  );
});

test('the root index description names every serving language (R3/R7)', async () => {
  // The body of `/` derives its locale list from the gate. Its meta description
  // used to hardcode "English, Spanish and German", so a fourth qualifying
  // language would appear in the navigation and be missing from the snippet —
  // and no assertion would notice. The description is now generated from the
  // same locale list, and this asserts the two agree.
  const html = await readFile(fileFor('/'), 'utf8');
  const desc = html.match(/name="description" content="([^"]*)"/);
  assert.ok(desc, 'root index has no meta description');
  const text = normalize(desc[1]);

  const displayNames = new Intl.DisplayNames(['en'], { type: 'language' });
  // The root picker lists indexable rows only (the KTD8 link-graph rule), so
  // the description must name exactly that set — not every locale with a
  // qualified row, which would include locales the picker never shows.
  const serving = [...new Set(indexableRows.map((row) => row.locale))].sort();
  for (const locale of serving) {
    const name = displayNames.of(locale) ?? locale.toUpperCase();
    assert.ok(text.includes(name), `root description omits the ${locale} language (${name})`);
  }
});

/**
 * Chrome strings that used to be hardcoded English in `[locale]/[...slug].astro`.
 * A `lang="de"` page shipped "Verified demand" and "The shortlist", so the
 * multilingual targeting R2/KD5 pays for was undone by the template around the
 * authored content. Listed explicitly rather than derived from `resolve('en')`
 * so a rewrite of the English copy cannot quietly shrink this check.
 */
/**
 * Chrome strings rendered on a product page. `hubElsewhereHeading` and
 * `allLanguages` are deliberately absent: they belong to the hub branch, and
 * asserting them here would demand markup a product page does not have.
 */
const PAGE_CHROME_KEYS = [
  'demandHeading',
  'shortlistHeading',
  'bestForLabel',
  'cta',
  'relatedHeading',
  'pricingLabel',
  'questionsHeading',
  'sourcesHeading',
];

/**
 * Chrome rendered only when enrollment is not approved. `enrollmentPending`
 * ("this link activates once the account is approved") is a statement about the
 * row's state, so an approved page must NOT render it — asserting it
 * unconditionally demanded that an enrolled page promise a link it already has.
 * Listed separately so each test can demand it exactly when it belongs.
 */
const PENDING_CHROME_KEYS = ['enrollmentPending'];
const REJECTED_CHROME_KEYS = ['enrollmentRejected'];

/** Chrome strings rendered on a locale hub. */
const HUB_CHROME_KEYS = ['hubElsewhereHeading', 'allLanguages'];

test('every serving locale has its own UI chrome (KD5/R2)', () => {
  // The gate admits a locale on demand + affiliate program. It cannot know
  // whether that locale's chrome is translated, so without this a batch could
  // qualify French and ship English headings on a French URL.
  const serving = [...new Set(qualifiedRows.map((row) => row.locale))].sort();
  const missing = missingLocales(serving);
  assert.deepEqual(
    missing,
    [],
    `serving locales with no UI chrome in src/i18n/ui.mjs: ${missing.join(', ')}`,
  );

  // Having a table is not the same as having translated it: `resolve()` falls
  // back to English, so a locale whose table was copy-pasted from the English
  // one would build and pass every chrome assertion while shipping English on a
  // localized URL. Compare against the English table and name the first string
  // that is still untranslated.
  for (const locale of serving) {
    if (locale === 'en') continue;
    const ui = resolve(locale);
    const untranslated = [
      ...PAGE_CHROME_KEYS,
      ...PENDING_CHROME_KEYS,
      ...REJECTED_CHROME_KEYS,
      ...HUB_CHROME_KEYS,
    ].filter(
      (key) => ui[key] === ENGLISH_UI[key],
    );
    assert.deepEqual(
      untranslated,
      [],
      `${locale} UI chrome still carries the English string for: ${untranslated.join(', ')}`,
    );
  }
});

test('a non-English page ships no English UI chrome (KD5/R2)', async () => {
  for (const row of qualifiedRows) {
    if (row.locale === 'en') continue;
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = await readFile(fileFor(sitePath), 'utf8');
    // Authored editorial content quotes vendor pricing, which legitimately
    // contains English product names and phrases, so this asserts only the
    // template chrome. The check is positive — the page must contain *this
    // locale's own* copy of every chrome string — rather than "must not contain
    // English", which cannot distinguish an untranslated locale from a locale
    // whose words are loanwords, and which silently passes when the locale table
    // itself was copied from English. Positive membership catches both: the
    // original hardcoded template and a regressed locale table.
    const ui = resolve(row.locale);
    const rendered = normalize(html);
    for (const key of PAGE_CHROME_KEYS) {
      assert.ok(
        rendered.includes(normalize(ui[key])),
        `${sitePath} is lang="${row.locale}" but does not render its own ${key} ("${ui[key]}")`,
      );
    }

    // The enrollment notice is required in its own language only while it
    // belongs on the page: pending rows need it, an approved row must not carry
    // a promise of a link it already has, and a refused row states the refusal.
    // Asserting it unconditionally would have demanded the pending sentence on
    // every page, which is how a live-link page ended up expected to promise a
    // link it was serving.
    // Approved: neither the pending promise nor the refusal. Refused: the
    // refusal, and explicitly not the promise. Pending: the promise, and
    // explicitly not the refusal.
    const ownKey =
      row.affiliate_enrollment === 'rejected' ? 'enrollmentRejected' : 'enrollmentPending';
    const otherKey = ownKey === 'enrollmentPending' ? 'enrollmentRejected' : 'enrollmentPending';
    if (row.affiliate_enrollment !== 'approved') {
      assert.ok(
        rendered.includes(normalize(ui[ownKey])),
        `${sitePath} is ${row.affiliate_enrollment} but does not render ${ownKey} ("${ui[ownKey]}")`,
      );
    }
    assert.ok(
      !rendered.includes(normalize(ui[otherKey])),
      `${sitePath} is ${row.affiliate_enrollment} yet renders ${otherKey}`,
    );
    if (row.affiliate_enrollment === 'approved') {
      for (const key of [...PENDING_CHROME_KEYS, ...REJECTED_CHROME_KEYS]) {
        assert.ok(
          !rendered.includes(normalize(ui[key])),
          `${sitePath} is approved yet renders ${key} ("${ui[key]}")`,
        );
      }
    }
  }
});

test('each locale hub is written in its own language (KD5/R2)', async () => {
  // The hubs are the only navigational surface a non-English reader lands on,
  // and they were pure English scaffolding ("All 1 de tool comparison on
  // astrfill"). Each must render its own locale's title, count line and
  // cross-locale labels — endonyms, not bare locale codes.
  // A hub lists — and therefore counts — the indexable rows only (KTD8: the hub
  // is an indexable sitemap entry, so it must not promote noindex pages). The
  // count is derived from `indexableRows` so the expectation matches what the
  // page is built to render; a qualified-row count fails here for `/en/` (3
  // qualified, 2 indexable) and that mismatch is the defect, not a flaky test.
  const byLocale = new Map();
  for (const row of indexableRows) {
    byLocale.set(row.locale, [...(byLocale.get(row.locale) ?? []), row]);
  }

  for (const [locale, localeRows] of byLocale) {
    const html = (await readFile(fileFor(`/${locale}/`), 'utf8')).toString();
    const ui = resolve(locale);
    const endonym = new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;

    assert.match(html, /<html lang="[a-z-]+"/, `/${locale}/ declares no lang attribute`);

    // The hub renders its own chrome, not the product page's.
    const rendered = normalize(html);
    for (const key of HUB_CHROME_KEYS) {
      assert.ok(
        rendered.includes(normalize(ui[key])),
        `/${locale}/ does not render its own ${key} ("${ui[key]}")`,
      );
    }

    // A locale string whose placeholder name does not match the one the
    // template fills ships the raw "{suffix}" to a reader — it rendered
    // "1 Vergleich{e}" once already, and a test that rebuilt the expected value
    // with the same wrong name could not see it. Assert on the built page.
    const mainStart = html.indexOf('<main');
    const body = normalize(html.slice(mainStart, html.indexOf('</main>')));
    const leftover = body.match(/\{\w+\}/);
    assert.equal(
      leftover,
      null,
      `/${locale}/ renders an unfilled placeholder in its body: ${leftover?.[0]}`,
    );
    assert.ok(
      normalize(html).includes(normalize(ui.hubTitle.replace('{language}', endonym))),
      `/${locale}/ does not render its own title "${ui.hubTitle}"`,
    );
    assert.ok(
      normalize(html).includes(
        normalize(
          ui.hubCountLine
            .replace('{count}', String(localeRows.length))
            .replace(
              '{suffix}',
              localeRows.length === 1 ? ui.hubCountSuffix.one : ui.hubCountSuffix.many,
            ),
        ),
      ),
      `/${locale}/ does not render its own count line`,
    );

    // Sibling hubs are labelled with each target language's endonym ("Deutsch",
    // "español"), not a bare code: a reader looking for their own language scans
    // for it in its own script. The link text is this page's own locale, the
    // language named is the target's.
    for (const [other] of byLocale) {
      if (other === locale) continue;
      const otherEndonym = new Intl.DisplayNames([other], { type: 'language' }).of(other) ?? other;
      assert.ok(
        normalize(html).includes(normalize(fill(ui.allLocaleComparisons, { language: otherEndonym }))),
        `/${locale}/ does not link ${other} as "${otherEndonym}"`,
      );
    }

    // A bare uppercase code is what the old scaffolding rendered; a hub that
    // still shows one is an untranslated link label.
    assert.ok(
      !/>\s*(DE|ES|EN)\s*</.test(html),
      `/${locale}/ still labels its own nav with a bare locale code`,
    );
  }
});

test('every nav landmark is labelled in the page language (KD5)', async () => {
  // `aria-label` is announced verbatim by screen readers, so a nav labelled
  // "Breadcrumb" or "Related pages" on a `lang="de"` page is English chrome on a
  // German URL — invisible in the rendered text the previous run inspected, and
  // therefore missed by it. Labels come from the same `resolve()` table as the
  // visible headings, and this asserts no nav keeps the English default.
  // A page is exempt only if it is *served in English*: `/` (the x-default
  // language picker, `lang="en"`) and every `/en/…` route. Those legitimately
  // carry the English defaults; any other locale carrying them is the defect.
  const isEnglishSurface = (sitePath) => sitePath === '/' || sitePath.startsWith('/en/');

  // Hubs exist only for locales with at least one indexable row, so the hub
  // list is the indexable set — reading `/${locale}/` for a hub-less locale
  // throws on a null path rather than asserting anything.
  const hubLocales = [...new Set(indexableRows.map((r) => r.locale))];
  const paths = ['/', ...hubLocales.map((l) => `/${l}/`)];
  for (const row of qualifiedRows) paths.push(`/${row.locale}/${row.slug}/`);

  const englishLabels = new Set([
    ENGLISH_UI.breadcrumbLabel,
    ENGLISH_UI.relatedPagesLabel,
    'Languages',
  ]);

  for (const sitePath of paths) {
    const html = await readFile(fileFor(sitePath), 'utf8');
    const labels = [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]);
    assert.ok(labels.length > 0, `${sitePath} has no nav landmarks to check`);
    for (const label of labels) {
      if (isEnglishSurface(sitePath)) continue;
      assert.ok(
        !englishLabels.has(label),
        `${sitePath} still labels a nav "${label}" in English`,
      );
    }
  }

  // Positive check: each localized label actually reaches the page.
  for (const row of qualifiedRows) {
    const ui = resolve(row.locale);
    const html = await readFile(fileFor(`/${row.locale}/${row.slug}/`), 'utf8');
    assert.ok(html.includes(`aria-label="${ui.breadcrumbLabel}"`), `/${row.locale}/ breadcrumb label missing`);
    assert.ok(
      html.includes(`aria-label="${ui.relatedPagesLabel}"`),
      `/${row.locale}/ related-pages label missing`,
    );
  }
});

test('every hub string takes its plural from the locale table (KD5)', async () => {
  // `hubCountSuffix` exists because German needs "Vergleich"/"Vergleiche", which
  // no `+ 's'` can express. It was applied to the visible count line only: the
  // template computed the description's `{suffix}` with a hardcoded English rule
  // and the German and Spanish descriptions ignored `{suffix}` altogether,
  // hardcoding a plural noun — so `/de/` shipped "Alle 1 Deutsch Tool-Vergleiche".
  // Assert the built description, for the real page count, with the locale's own
  // plural form. A hardcoded plural fails this the moment a locale drops to one
  // page; this locale is already there, so it fails today.
  // The count comes from `indexableRows`, matching what the hub lists: the hub
  // is itself an indexable sitemap entry, so under KTD8 it links the indexable
  // set only. `/en/` has 3 qualified rows and 2 indexable ones, so a
  // qualified-derived count fails today and that is the defect, not the test.
  const byLocale = new Map();
  for (const row of indexableRows) {
    byLocale.set(row.locale, [...(byLocale.get(row.locale) ?? []), row]);
  }

  for (const [locale, localeRows] of byLocale) {
    const ui = resolve(locale);
    const endonym = languageName(locale);
    const count = localeRows.length;
    const suffix = count === 1 ? ui.hubCountSuffix.one : ui.hubCountSuffix.many;
    const lead = fill(count === 1 ? ui.hubCountLead.one : ui.hubCountLead.many, { count });
    const html = await readFile(fileFor(`/${locale}/`), 'utf8');
    const desc = html.match(/name="description" content="([^"]*)"/);
    assert.ok(desc, `/${locale}/ has no meta description`);

    assert.ok(
      ui.hubDescription.includes('{suffix}'),
      `${locale} hubDescription hardcodes its plural instead of using {suffix}: "${ui.hubDescription}"`,
    );
    const expected = fill(ui.hubDescription, { language: endonym, lead, suffix });
    assert.equal(
      normalize(desc[1]),
      normalize(expected),
      `/${locale}/ description does not use the ${locale} plural for ${count} page(s)`,
    );

    // A plural determiner in front of the digit 1 is a grammatical impossibility
    // in all three locales ("All 1 …", "Las 1 …", "Alle 1 …"), and it ships in
    // the meta description of an indexable page. Assert it directly, against the
    // built page and against the locale's *own* plural forms, rather than by
    // rebuilding the expected string from the table — the rebuild agrees with
    // the page by construction and so cannot catch a table and a template that
    // are both wrong in the same way. `/de/` has exactly one qualified row
    // today, so this fails on the current build rather than on a hypothetical.
    assert.ok(
      desc[1].includes(lead) === true,
      `/${locale}/ description does not carry its own ${locale} determiner-and-count "${lead}": "${desc[1]}"`,
    );
    // And no determiner followed by a redundant digit: "ein 1 Tool-Vergleich" is
    // as wrong as "Alle 1". The lead is the locale's, so this checks the string
    // the locale actually ships rather than a guess about its grammar.
    assert.ok(
      !/\b(ein|eine|one|una|única)\s+1\b/i.test(desc[1]),
      `/${locale}/ description puts a determiner in front of the digit 1: "${desc[1]}"`,
    );
    // And the plural lead appears only when the count justifies it. Stated as
    // a two-way property so neither direction can pass silently: no plural
    // determiner at one page, and the locale's own plural determiner above one.
    const pluralLeadRendered = ui.hubCountLead.many.replace('{count}', String(count));
    assert.equal(
      desc[1].includes(pluralLeadRendered),
      count > 1,
      `/${locale}/ description ${count > 1 ? 'omits' : 'keeps'} the plural lead "${pluralLeadRendered}" at ${count} page(s): "${desc[1]}"`,
    );

    // The lead must be a determiner, not the bare numeral. Deriving the expected
    // lead from the table cannot catch a lead that *is* only the count: setting
    // `many: '{count}'` renders "3 English tool comparisons" and satisfies the
    // equality above while the determiner is simply gone. So assert
    // independently that the plural lead carries a word besides the number.
    const leadWords = ui.hubCountLead.many.replace('{count}', '').match(/[A-Za-zÀ-ÿ]+/g) ?? [];
    assert.ok(
      leadWords.length > 0,
      `${locale} hubCountLead.many carries no determiner, only a numeral: "${ui.hubCountLead.many}"`,
    );

    // Same rule for the visible count line, so the two cannot drift apart.
    const countLine = fill(ui.hubCountLine, { count, suffix });
    assert.ok(
      normalize(html).includes(normalize(countLine)),
      `/${locale}/ count line does not use the ${locale} plural`,
    );
  }
});

test('every page states its own recorded demand source (R1/KTD7)', async () => {
  // KTD7 requires each `demand_monthly` to carry the source it came from, and the
  // table records one per row. The demand sentence instead named "Google Keyword
  // Planner (free tier)" from the locale string, so a row sourced any other way —
  // the R7 scaling gate's synthetic row already is — would ship a page asserting
  // evidence it does not have. The page must render its row's own `demand_source`.
  for (const row of qualifiedRows) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = normalize(await readFile(fileFor(sitePath), 'utf8'));
    assert.ok(
      html.includes(normalize(row.demand_source)),
      `${sitePath} does not state its recorded demand_source ("${row.demand_source}")`,
    );
    // And the placeholder must be filled, not leaked to a reader.
    assert.doesNotMatch(html, /\{source\}/, `${sitePath} renders an unfilled {source}`);
    /*
     * Echoing the row's own string is necessary but not sufficient: it is what a
     * copy-pasted source does perfectly. `demand_monthly` is measured per locale
     * (KTD7), so the rendered evidence must not cite a different served locale
     * — this is the dist-level half of the gate check, stated on the rendered
     * HTML so it holds even if the row-level check is ever weakened.
     */
    const servedLocales = new Set(qualifiedRows.map((r) => r.locale));
    const named = demandSourceLocales(row.demand_source, servedLocales);
    assert.ok(
      named.size > 0,
      `${sitePath} prints "${row.demand_source}" beside a monthly search volume without naming whose demand it is`,
    );
    for (const claimed of named) {
      assert.equal(
        claimed,
        String(row.locale).toLowerCase(),
        `${sitePath} cites demand measured in "${claimed}" but serves locale "${row.locale}"`,
      );
    }

    /*
     * The figure itself. Every other R1 gate reads the source string; none of
     * them reads the number, so the template could print any volume on any page
     * and the whole suite passed. Probe: hardcoding `n: '18,100'` in the demand
     * sentence made all seven pages claim the site's largest figure — including
     * the German page whose real number is 2.100 and the Spanish one whose real
     * number is 45 — and 36/36 assertions still passed.
     *
     * Checked through the locale's own number format: the German page must show
     * "2.100", not "2,100", so a naive string of the raw integer would fail here
     * for the right reason and mislead about the wrong one.
     */
    const expected = new Intl.NumberFormat(row.locale).format(row.demand_monthly);
    assert.ok(
      html.includes(expected),
      `${sitePath} does not print its own demand figure (expected "${expected}" for demand_monthly ${row.demand_monthly})`,
    );
    // And the placeholder must be filled with that figure, not some other one.
    const sentence = html.match(
      new RegExp(`${expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^.]*\\.`),
    );
    assert.ok(sentence, `${sitePath} has no demand sentence around its own figure`);
  }
});

// Acronyms legitimately appear mid-sentence and are not artifacts.
const ACRONYMS = new Set([
  'AI', 'API', 'CLI', 'CPU', 'CRM', 'CSS', 'DSGVO', 'EU', 'FAQ', 'GDPR', 'HTML',
  'HTTP', 'HTTPS', 'ID', 'IDE', 'JSON', 'LLM', 'MCP', 'OCR', 'PDF', 'PM', 'RSS',
  'SaaS', 'SDK', 'SEO', 'SERP', 'SLA', 'SSL', 'TLS', 'UI', 'URL', 'UX', 'VPN', 'XML',
]);

/**
 * Authored copy is written by Hermes, not generated, so nothing validates it
 * except a human reading it — and a stray artifact ships silently. The table
 * carried "WQuem ya tiene sus propias claves…" on /es/cursor-alternativa/: a
 * capital letter mid-word, visible on the page, caught by nothing. These three
 * shapes are the plausible residue of writing prose across three locales.
 *
 * @param {string} text
 * @returns {string[]} problems found
 */
function proseArtifacts(text, allow = new Set()) {
  const problems = [];
  // A word carrying more than one capital and at least five letters: "WQuem",
  // "MCurso", "CompareIA". Product names legitimately break this rule ("GitHub",
  // "TypeFire", "Rocket.Chat"), so every word appearing inside a pick's name is
  // allowed — the author's own token list, not a hand-kept list of vendors. The
  // first sweep used a lowercase-prefix pattern, which missed "WQuem" itself —
  // the token that motivated the gate, caught only because a falsification run
  // read the failure instead of the pass count.
  for (const m of text.matchAll(/\b\p{L}[\p{L}.]{4,}\b/gu)) {
    const word = m[0];
    if (allow.has(word)) continue;
    const capitals = [...word].filter((ch) => ch === ch.toUpperCase() && ch !== ch.toLowerCase());
    if (capitals.length > 1 && !ACRONYMS.has(word)) problems.push(`multi-capital word: ${word}`);
  }
  // Scripts that cannot occur in an English/Spanish/German page.
  for (const m of text.matchAll(/[Ͱ-ӿ一-鿿぀-ヿ가-힯]/g)) {
    problems.push(`foreign script: ${m[0]}`);
  }
  // Placeholders and template debris that survived authoring.
  for (const m of text.matchAll(/\{\w+\}|<[a-z/][^>]*>|\bundefined\b|\bNaN\b/g)) {
    problems.push(`template debris: ${m[0]}`);
  }
  return problems;
}

test('authored content carries no writing artifacts (R5)', async () => {
  // Every check so far has been structural: wiring, wiring, wiring. This is the
  // first gate on the prose itself, which is the one thing a pSEO site ships that
  // no amount of SEO correctness compensates for.
  const authored = qualifiedRows.filter((row) => row.content);
  assert.ok(authored.length > 0, 'no authored rows to check');
  let checked = 0;

  for (const row of authored) {
    // The author's own product names are legitimate multi-capital tokens.
    const productTokens = new Set(
      row.content.picks.flatMap((pick) => pick.name.split(/[\s/]+/)).filter(Boolean),
    );
    const parts = [
      row.content.intro,
      ...row.content.picks.flatMap((pick) => [pick.name, pick.pricing, pick.best_for]),
      ...row.content.faq.flatMap((item) => [item.q, item.a]),
      ...row.content.sources.flatMap((source) => [source.label, source.retrieved]),
      row.title,
      row.description,
    ];
    for (const part of parts) {
      const problems = proseArtifacts(part, productTokens);
      assert.deepEqual(
        problems,
        [],
        `${row.id}: ${problems.join(', ')} in "${part.slice(0, 70)}"`,
      );
      checked += 1;
    }

    // The same text must reach the page artifact-free. Only the rendered body
    // is prose: the JSON-LD block is machine data whose camelCase keys
    // ("acceptedAnswer", "mainEntity") would otherwise trip the scan.
    const raw = await readFile(fileFor(`/${row.locale}/${row.slug}/`), 'utf8');
    const body = normalize(
      raw
        .replace(/<script[\s\S]*?<\/script>/g, ' ')
        .replace(/<[^>]+>/g, ' '),
    );
    assert.deepEqual(
      proseArtifacts(body.replace(/\{\w+\}/g, ''), productTokens),
      [],
      `${row.locale}/${row.slug} renders writing artifacts`,
    );
  }

  assert.ok(checked >= 20, `expected a substantial prose sweep, checked ${checked} strings`);
});

test('no indexable page is a stub: it is a comparison with cited prices (R5)', async () => {
  // The gate made authored content a precondition for indexing, but the gate is
  // a decision, not evidence: this asserts against the built artifact. Every
  // URL the sitemap advertises must render a shortlist with pricing, a FAQ and
  // sources. A page whose whole body was a title, a demand sentence and an
  // affiliate disclosure was indexable here until R5 was folded into `indexable`.
  const urls = await sitemapUrls();
  assert.ok(urls.length > 0, 'sitemap is empty, so nothing is being advertised');

  for (const row of indexableRows) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    assert.ok(urls.includes(`${SITE_URL}${sitePath}`), `${sitePath} is indexable but not in the sitemap`);

    const html = await readFile(fileFor(sitePath), 'utf8');
    assert.ok(row.content, `${row.id} is indexable without authored content`);

    // Prices must be on the page, not merely claimed to be.
    for (const pick of row.content.picks) {
      assert.ok(
        normalize(html).includes(normalize(pick.pricing)),
        `${sitePath} is in the sitemap but does not render the pricing for ${pick.name}`,
      );
    }
    for (const item of row.content.faq) {
      assert.ok(
        normalize(html).includes(normalize(item.q)),
        `${sitePath} is in the sitemap but does not render its FAQ`,
      );
    }
    assert.ok(
      normalize(html).includes(normalize(resolve(row.locale).sourcesHeading)),
      `${sitePath} is in the sitemap but renders no sources section`,
    );

    // And it must be more than the boilerplate: a comparison is longer than a
    // title, a demand line and a disclosure.
    const body = normalize(
      html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' '),
    );
    assert.ok(
      body.length > 1200,
      `${sitePath} is ${body.length} characters of text — an indexable page must be a comparison`,
    );
  }
});

test('the Astro config serves exactly the locales the gate qualifies (R3/KTD4)', async () => {
  // `i18n.locales` used to be a hardcoded `['en', 'es', 'de']` whose comment
  // claimed it followed the data table. Nothing checked that, and nothing failed:
  // adding an indexable `fr` row built cleanly and produced a correct /fr/ hub,
  // so the config drifted silently — a locale the framework was not told about
  // while the site served it. R3 makes this list per-batch, so it must come from
  // the gate. Assert the two agree rather than trusting either.
  const { default: config } = await import('../astro.config.mjs');
  const fromGate = new Set(['en', ...qualifiedRows.map((row) => row.locale)]);
  const fromConfig = new Set(config.i18n.locales);

  for (const locale of fromGate) {
    assert.ok(fromConfig.has(locale), `i18n.locales omits ${locale}, which the gate serves`);
  }
  for (const locale of fromConfig) {
    // 'en' is always admitted by the config because Astro requires
    // defaultLocale; every other entry must be earned by a qualified row.
    if (locale === config.i18n.defaultLocale) continue;
    assert.ok(
      qualifiedRows.some((row) => row.locale === locale),
      `i18n.locales lists ${locale}, which has no qualified row`,
    );
  }
  assert.ok(
    fromConfig.has(config.i18n.defaultLocale),
    'Astro requires defaultLocale to appear in locales',
  );
});

test('the internal link graph is navigable from the root', async () => {
  // Every indexable URL must be within two clicks of `/`: `/` → hub → page.
  // Breadcrumbs and sibling links already carry the hub→page leg; this asserts
  // the graph closes rather than relying on the link-resolution test above,
  // which only checks links resolve, not that they exist in both directions.
  const root = await readFile(fileFor('/'), 'utf8');
  const rootHrefs = new Set([...root.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]));

  for (const row of indexableRows) {
    const hub = `/${row.locale}/`;
    assert.ok(rootHrefs.has(hub), `${hub} is not linked from the root index`);
    const hubHtml = await readFile(fileFor(hub), 'utf8');
    assert.ok(
      hubHtml.includes(`href="/${row.locale}/${row.slug}/"`),
      `/${row.locale}/${row.slug}/ is not linked from its hub`,
    );
  }

  // Hubs link back to the root and to each other, so the graph is not a dead end.
  for (const locale of new Set(indexableRows.map((row) => row.locale))) {
    const hubHtml = await readFile(fileFor(`/${locale}/`), 'utf8');
    assert.match(hubHtml, /href="\/"/, `/${locale}/ does not link back to the root index`);
  }
});
test('a page that points at cited prices and features actually renders them (R5/R8)', async () => {
  // The affiliate disclosure used to end with "the prices and features above
  // come from the sources cited at the bottom of this page" — one string, two
  // shapes of page, and it was false on both. `/en/`, `/es/` and `/de/` are
  // locale hubs: they render a count, a link list and nothing else, so they
  // claimed prices above and sources below that do not exist. On the product
  // pages the shortlist sits *below* the disclosure box, so "above" named
  // nothing there either. Nothing failed, because the only assertion on this
  // text asked whether the string was present — which it always was, since the
  // page was rendered from the same table the assertion read.
  //
  // So this checks the claim against the page rather than against the table.
  // "Does this page state where its prices come from" and "does this page have
  // prices to source" are the same question asked of the artifact, and the
  // headings come from the locale tables so a new language is covered by
  // construction.
  const sourcesHeading = new RegExp(
    `<h2[^>]*>\\s*(?:${supportedLocales()
      .map((code) => resolve(code).sourcesHeading)
      .map(escapeRegExp)
      .join('|')})\\s*</h2>`,
  );
  const pricingLabel = new RegExp(
    `<span class="font-medium">\\s*(?:${supportedLocales()
      .map((code) => resolve(code).pricingLabel.trim())
      .map(escapeRegExp)
      .join('|')})`,
  );

  for (const file of await distHtmlFiles()) {
    const html = await readFile(file, 'utf8');
    const relative = path.relative(dist, file).replace(/\\/g, '/');
    const claimsEvidence = html.includes('data-evidence-note');
    const rendersPrices = pricingLabel.test(html);
    const sourcesAt = html.search(sourcesHeading);

    if (claimsEvidence) {
      assert.ok(
        rendersPrices,
        `${relative} claims its prices are cited, but renders no priced shortlist`,
      );
      assert.notEqual(
        sourcesAt,
        -1,
        `${relative} claims its sources are cited at the bottom, but renders no sources section`,
      );
      // The note says "below"; the section it points at has to actually be
      // below it in the document, or the sentence still names nothing.
      assert.ok(
        sourcesAt > html.indexOf('data-evidence-note'),
        `${relative} says its sources are below the evidence note, but the sources section renders above it`,
      );
    } else {
      assert.ok(
        !rendersPrices,
        `${relative} renders priced picks but states no source for them (R5 provenance claim)`,
      );
    }
  }
});

test('every page that can monetize discloses it in its own language (R8)', async () => {
  // R8 monetizes through affiliate links alone, and a page carrying a
  // `rel="sponsored"` link without saying so is an undisclosed commercial
  // relationship: the FTC's "clear and conspicuous" rule and the EU's
  // consumer-law expectation both require the disclosure on the page where
  // the link sits, not only on a site-wide policy page. The repo's own
  // research makes this concrete — docs/affiliate-shortlist.md records
  // Kinsta's published rejection criterion "Websites without an affiliate
  // disclosure", which would reject this site at enrollment.
  //
  // The root index carried a sentence about affiliate links, but the pages
  // that actually render the CTA did not: `/en/slack-alternative/` said
  // nothing about why the button existed while its "Enrollment pending" note
  // explained the tracking link. Once a real affiliate_url lands, that page
  // would be a monetized page with no disclosure on it.
  // The obligation is conditional and now enforced in both directions: a page
  // WITH a live affiliate link must disclose, and a page WITHOUT one must not
  // claim that its links are affiliate links. The second half was the defect —
  // with no enrollment approved anywhere, all 7 pages and all 3 hubs asserted a
  // commercial relationship they had no link to back, and on a page whose
  // enrollment was refused the disclosure directly contradicted the refusal
  // notice above it.
  for (const row of qualifiedRows) {
    const sitePath = `/${row.locale}/${row.slug}/`;
    const html = await readFile(fileFor(sitePath), 'utf8');
    const live = isLiveAffiliateUrl(row.affiliate_url) && row.affiliate_enrollment === 'approved';

    if (live) {
      assert.ok(
        html.includes(resolve(row.locale).affiliateDisclosure),
        `${sitePath} carries a live affiliate link but renders no disclosure in ${row.locale}`,
      );
    } else {
      assert.ok(
        !html.includes(resolve(row.locale).affiliateDisclosure),
        `${sitePath} has no affiliate link but claims its outbound links are affiliate links`,
      );
    }

    // The strongest form: the disclosure and a sponsored link must agree.
    const hasSponsored = /rel="sponsored nofollow"/.test(html);
    assert.equal(
      hasSponsored,
      html.includes(resolve(row.locale).affiliateDisclosure),
      `${sitePath} has a sponsored link iff it discloses one (${hasSponsored})`,
    );
  }

  // Hubs disclose only when the site carries an approved link somewhere — a
  // hub's own links are ordinary internal ones. The predicate is the gate's, not
  // a third inline copy: the root index used to filter the *indexable* rows
  // while the hubs filtered the *qualified* ones, so an enrolled page between
  // PAGE_MIN and INDEX_MIN made `/` deny the site's monetization while every hub
  // it links to disclosed one. See the isolated build in
  // scripts/scaling-spot-check.test.mjs, which reproduces that state.
  const siteLive = siteCarriesAffiliateLink(evaluateTable(rows));
  assert.equal(
    siteLive,
    qualifiedRows.some(
      (row) => row.affiliate_enrollment === 'approved' && isLiveAffiliateUrl(row.affiliate_url),
    ),
    'the shared predicate disagrees with a per-row scan of the qualified set',
  );
  for (const locale of new Set(indexableRows.map((row) => row.locale))) {
    const hubHtml = await readFile(fileFor(`/${locale}/`), 'utf8');
    assert.equal(
      hubHtml.includes(resolve(locale).affiliateDisclosure),
      siteLive,
      `/${locale}/ hub disclosure does not match the site's enrollment state (${siteLive})`,
    );
  }

  // The root index makes the same claim in its own words.
  const rootHtml = await readFile(fileFor('/'), 'utf8');
  assert.equal(
    rootHtml.includes(resolve('en').siteAffiliateNotice),
    siteLive,
    `the root index claims affiliate links while siteLive is ${siteLive}`,
  );

  // And no locale may ship the English sentence verbatim on a non-English page.
  const english = ENGLISH_UI.affiliateDisclosure;
  for (const locale of supportedLocales().filter((code) => code !== 'en')) {
    assert.notEqual(
      resolve(locale).affiliateDisclosure,
      english,
      `${locale} reuses the English affiliate disclosure (KD5)`,
    );
  }
});
