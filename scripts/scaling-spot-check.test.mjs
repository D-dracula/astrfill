import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile, symlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { resolve } from '../src/i18n/ui.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');

/** Files an Astro build needs; `node_modules` is symlinked instead of copied. */
const PROJECT_ENTRIES = ['astro.config.mjs', 'package.json', 'tsconfig.json', '.nvmrc', 'src', 'scripts', 'data', 'public'];

/** A row above INDEX_MIN in a locale that already has a qualified page. */
const SCALING_ROW = {
  id: 'en-linear-alternative',
  locale: 'en',
  tool: 'Linear',
  tool_slug: 'linear',
  need: 'alternative',
  need_slug: 'alternative',
  slug: 'linear-alternative',
  title: 'Best Linear alternatives for issue tracking',
  description: 'Linear alternatives compared on pricing, keyboard shortcuts, and guest access.',
  demand_monthly: 1300,
  // Names `en` because the row is `en`: KTD7 measures demand per locale and the
  // gate refuses a source that names another market or none at all, so the
  // synthetic row must cite the market it is filed under.
  demand_source:
    'Synthetic row added by scripts/scaling-spot-check.test.mjs (R7 gate); en',
  affiliate_program: 'Pending enrollment — shortlist: ClickUp, Typeform, Hostinger',
  affiliate_program_source:
    'Synthetic row added by scripts/scaling-spot-check.test.mjs (R7 gate); affiliate terms not researched because the row never ships.',
  affiliate_url: 'PLACEHOLDER-en-linear-alternative',
  affiliate_enrollment: 'pending',
  affiliate_candidates: {
    shortlist: [
      {
        program: 'ClickUp',
        commission: 'n/a — synthetic row',
        approval: 'n/a — synthetic row',
        note: 'Synthetic scaling row: shape copied from a real row so the gate exercises the same schema path',
        apply_url: 'https://clickup.com/affiliate',
      },
    ],
    rejected_for_launch: [],
  },
  // Authored so the row clears R5's content requirement as well as INDEX_MIN:
  // the gate now only indexes a page that is an actual comparison, and this
  // test's claim is about a new URL reaching the *sitemap*, not merely existing.
  content: {
    intro: 'Linear alternatives compared on pricing, keyboard shortcuts, and guest access.',
    picks: [
      {
        name: 'Linear',
        url: 'https://linear.app/',
        pricing: 'Free: unlimited issues for small teams; paid tiers billed per seat per month',
        best_for: 'Teams that want issue tracking with a keyboard-first workflow',
      },
      {
        name: 'Plane',
        url: 'https://plane.so/',
        pricing: 'Free tier with limits; paid plans billed per seat per month',
        best_for: 'Self-hosting teams that need their own infrastructure',
      },
    ],
    faq: [
      { q: 'Is there a free tier?', a: 'Yes — Linear keeps a free tier for small teams.' },
      { q: 'Can Plane be self-hosted?', a: 'Yes, Plane can run on your own infrastructure.' },
    ],
    sources: [
      {
        label: 'Linear pricing (official page)',
        url: 'https://linear.app/pricing',
        retrieved: '2026-10-04',
      },
    ],
  },
};

/**
 * Copy the project into a temp dir and return the paths needed to run real
 * builds there. The working copy and its `dist/` are never touched, which is
 * what lets both gates below mutate `data/tools.json`.
 */
async function isolatedProject(t) {
  const workdir = await mkdtemp(path.join(tmpdir(), 'astrfill-scaling-'));
  t.after(() => rm(workdir, { recursive: true, force: true }));

  for (const entry of PROJECT_ENTRIES) {
    const from = path.join(repoRoot, entry);
    if (!existsSync(from)) continue;
    await cp(from, path.join(workdir, entry), { recursive: true });
  }
  const nodeModules = path.join(repoRoot, 'node_modules');
  assert.ok(existsSync(nodeModules), 'node_modules missing: run `npm ci` before the scaling check');
  await symlink(nodeModules, path.join(workdir, 'node_modules'), 'dir');

  const astroBin = await readFile(path.join(nodeModules, 'astro', 'package.json'), 'utf8').then(
    (pkg) => JSON.parse(pkg).bin,
  );
  assert.ok(astroBin, 'astro package.json exposes no bin entry');
  const astroEntry = path.join(nodeModules, 'astro', typeof astroBin === 'string' ? astroBin : astroBin.astro);

  return { workdir, astroEntry };
}

test('adding a qualified row yields a new URL with no template edits (R7 scaling gate)', { timeout: 300_000 }, async (t) => {
  const { workdir, astroEntry } = await isolatedProject(t);

  // Snapshot the template surface: the gate is only meaningful if these files
  // are untouched between the two builds.
  const templatePaths = ['src/pages', 'src/components', 'src/layouts', 'astro.config.mjs'];
  const before = new Map();
  for (const rel of templatePaths) {
    const abs = path.join(workdir, rel);
    if (existsSync(abs)) before.set(rel, await readFile(abs).catch(() => null));
  }

  const dataPath = path.join(workdir, 'data', 'tools.json');
  const originalData = await readFile(dataPath, 'utf8');

  async function buildAndCollect() {
    const outDir = path.join(workdir, 'dist');
    const result = spawnSync(process.execPath, [astroEntry, 'build', '--outDir', outDir], {
      cwd: workdir,
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production' },
    });
    assert.equal(result.status, 0, `astro build failed:\n${result.stdout}\n${result.stderr}`);
    const dirs = await readFile(path.join(outDir, 'en', 'index.html')).then(() => true, () => false);
    assert.ok(dirs, 'baseline build produced no English hub page');
    return outDir;
  }

  // Baseline: the synthetic row is not in the table, so its URL must not exist.
  const baselineOut = await buildAndCollect();
  assert.equal(
    existsSync(path.join(baselineOut, 'en', 'linear-alternative', 'index.html')),
    false,
    'baseline build must not emit the synthetic row',
  );

  // Add the row to the data table only — no template file changes.
  const patched = [...JSON.parse(originalData), SCALING_ROW];
  await writeFile(dataPath, `${JSON.stringify(patched, null, 2)}\n`);

  for (const [rel, contents] of before) {
    if (contents === null) continue;
    assert.deepEqual(await readFile(path.join(workdir, rel)), contents, `${rel} must not be edited for R7`);
  }

  const scaledOut = await buildAndCollect();
  const newPage = path.join(scaledOut, 'en', 'linear-alternative', 'index.html');
  assert.ok(existsSync(newPage), 'new qualified row did not produce a new URL');

  // The new row must be a real page, not just a file: it qualifies and indexes.
  const { evaluateTable, rankQualified } = await import('./validate-data.mjs');
  const flags = rankQualified(evaluateTable(patched)).find((row) => row.id === SCALING_ROW.id);
  assert.ok(flags?.qualified, 'synthetic row must qualify');
  assert.ok(flags.indexable, 'synthetic row must be indexable above INDEX_MIN');

  const html = await readFile(newPage, 'utf8');
  assert.match(html, new RegExp(SCALING_ROW.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.doesNotMatch(html, /name="robots" content="noindex/);

  // The pre-existing set must be unchanged: the added row only appends.
  assert.ok(existsSync(path.join(scaledOut, 'en', 'slack-alternative', 'index.html')));
  assert.ok(existsSync(path.join(scaledOut, 'es', 'slack-alternativa', 'index.html')));
});

/**
 * A locale whose qualified rows are all below INDEX_MIN emits no hub route —
 * an indexable sitemap entry whose list is empty is a worse artifact than none.
 * Its pages still build (PAGE_MIN earned them), and they used to link
 * `/{locale}/` twice: once in the breadcrumb, once as "all comparisons". Both
 * resolved to nothing, so the site shipped 404s on its own domain the moment
 * such a locale appeared. Nothing exercised that state: every committed locale
 * has an indexable row, so the bug only existed in a configuration the repo had
 * never built.
 */
test('a hub-less locale builds its pages without linking the missing hub', { timeout: 300_000 }, async (t) => {
  const { workdir, astroEntry } = await isolatedProject(t);

  const dataPath = path.join(workdir, 'data', 'tools.json');
  const rows = JSON.parse(await readFile(dataPath, 'utf8'));

  // Push every German row below INDEX_MIN, so de has qualified pages and no hub.
  const probe = rows.map((row) => (row.locale === 'de' ? { ...row, demand_monthly: 45 } : row));
  const deRows = probe.filter((row) => row.locale === 'de');
  assert.ok(deRows.length > 0, 'probe needs at least one de row');
  assert.ok(
    deRows.every((row) => row.demand_monthly < 100),
    'probe must put every de row below INDEX_MIN',
  );
  await writeFile(dataPath, `${JSON.stringify(probe, null, 2)}\n`);

  const outDir = path.join(workdir, 'dist');
  const result = spawnSync(process.execPath, [astroEntry, 'build', '--outDir', outDir], {
    cwd: workdir,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  assert.equal(result.status, 0, `astro build failed:\n${result.stdout}\n${result.stderr}`);

  // No hub route, and nothing in the sitemap advertises one.
  assert.equal(existsSync(path.join(outDir, 'de', 'index.html')), false, 'de has no indexable row but a hub was emitted');
  const sitemap = await readFile(path.join(outDir, 'sitemap-0.xml'), 'utf8').catch(() => '');
  assert.ok(!sitemap.includes('/de/'), 'the sitemap still advertises /de/');

  // The pages themselves still exist and are still crawlable by URL.
  for (const row of deRows) {
    const page = path.join(outDir, 'de', row.slug, 'index.html');
    assert.ok(existsSync(page), `${row.id} lost its page at PAGE_MIN`);
    const html = await readFile(page, 'utf8');
    assert.match(html, /name="robots" content="noindex/, `${row.id} should be noindex`);

    // And the hub link that would 404 is gone: every internal href resolves.
    assert.ok(!html.includes('href="/de/"'), `${row.id} still links the hub that does not exist`);
    assert.match(html, /href="\/"/, `${row.id} does not link back to the root picker`);

    const hrefs = [...html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]);
    for (const href of hrefs) {
      if (href.startsWith('/_astro') || href.includes('.')) continue;
      const clean = href.replace(/^\//, '').replace(/\/$/, '');
      const target = clean === '' ? path.join(outDir, 'index.html') : path.join(outDir, clean, 'index.html');
      assert.ok(existsSync(target), `${row.id} links ${href}, which no build produced`);
    }
  }

  // Locales that do have indexable rows keep their hubs and hub links.
  assert.ok(existsSync(path.join(outDir, 'en', 'index.html')), '/en/ lost its hub');
  const enHtml = await readFile(path.join(outDir, 'en', 'slack-alternative', 'index.html'), 'utf8');
  assert.match(enHtml, /href="\/en\/"/, '/en/slack-alternative/ lost its hub link');
});

/**
 * A locale whose applications were all *refused* must not be served, and its
 * pages must not describe a refusal as an application in progress.
 *
 * This is the state U4 step 1 is most likely to produce: the operator applies
 * to Typeform or ClickUp and is turned down for lack of traffic. Before this
 * gate, flipping every `de` row to `rejected` still built `/de/`, listed it in
 * the sitemap with two indexable pages, and each page told the German reader
 * "Registrierung ausstehend: Dieser Affiliate-Link wird aktiv, sobald das
 * Affiliate-Konto genehmigt ist" — promising an approval that had already been
 * denied. Nothing could catch it on the committed table: every row is
 * `pending`, so the rejected branch had never been built by any test or build.
 *
 * A *partially* rejected locale is asserted too, since R2 is per language: the
 * refusal is per row, and the surviving rows keep their pages and their own
 * refusal notice.
 */
test('a refused enrollment is disclosed as a refusal, not as a pending application (R2/R8/U4 step 1)', { timeout: 300_000 }, async (t) => {
  const { workdir, astroEntry } = await isolatedProject(t);

  const dataPath = path.join(workdir, 'data', 'tools.json');
  const rows = JSON.parse(await readFile(dataPath, 'utf8'));
  // `en` carries several rows, so one refusal can be probed alongside rows that
  // are still pending. `de` holds a single row and could not express "partly
  // refused" at all — which is itself why the refusal was invisible until probed.
  const enRows = rows.filter((row) => row.locale === 'en' && row.demand_monthly >= 10);
  assert.ok(enRows.length >= 2, 'probe needs at least two qualifying en rows');

  const target = enRows[0];
  const probe = rows.map((row) =>
    row.id === target.id ? { ...row, affiliate_enrollment: 'rejected' } : row,
  );
  await writeFile(dataPath, `${JSON.stringify(probe, null, 2)}\n`);

  // The locale survives — R2 is per language, and one refusal is not a verdict
  // on the other rows — and the refusal stays carried on the row itself.
  const { evaluateTable, localesWithProgram } = await import('./validate-data.mjs');
  assert.ok(localesWithProgram(probe).has('en'), 'one refusal revoked the whole locale');
  const flags = evaluateTable(probe).find((row) => row.id === target.id);
  assert.ok(flags.qualified, 'the refused row lost its page at PAGE_MIN');
  assert.ok(flags.indexable, 'the refused row lost indexing it still earns on demand');

  const outDir = path.join(workdir, 'dist');
  const result = spawnSync(process.execPath, [astroEntry, 'build', '--outDir', outDir], {
    cwd: workdir,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  assert.equal(result.status, 0, `astro build failed:\n${result.stdout}\n${result.stderr}`);

  const ui = resolve(target.locale);

  // The refused row keeps its page but says what happened, and offers no way to
  // be misled about a program that pays nothing.
  const refusedHtml = await readFile(path.join(outDir, target.locale, target.slug, 'index.html'), 'utf8');
  assert.match(refusedHtml, /data-cta-state="enrollment-rejected"/, 'the refused row is marked pending');
  assert.ok(refusedHtml.includes(ui.enrollmentRejected), 'the refusal is not disclosed on the page');
  assert.ok(
    !refusedHtml.includes(ui.enrollmentPending),
    'a refused enrollment still promises activation on approval',
  );
  assert.doesNotMatch(refusedHtml, /rel="sponsored nofollow"/, 'a refused program still renders a sponsored CTA');

  // Its locale-mates that are still pending are untouched: enrollment is per row.
  for (const other of enRows.filter((row) => row.id !== target.id)) {
    const html = await readFile(path.join(outDir, other.locale, other.slug, 'index.html'), 'utf8');
    assert.match(
      html,
      /data-cta-state="enrollment-pending"/,
      `${other.id} lost its own state to a neighbouring row's refusal`,
    );
    assert.ok(html.includes(ui.enrollmentPending), `${other.id} lost its notice`);
    assert.ok(!html.includes(ui.enrollmentRejected), `${other.id} claims a refusal that was not its own`);
  }

  // Every other locale is unaffected.
  for (const locale of ['de', 'es']) {
    assert.ok(existsSync(path.join(outDir, locale, 'index.html')), `/${locale}/ lost its hub`);
  }
});

/**
 * A locale where *every* enrollment was refused serves nothing at all.
 *
 * R2 admits a language only when "an affiliate program accepting that language
 * exists", and AE2 defers the language otherwise. A refusal is evidence the
 * program does not accept us, so with no pending or approved row left on record
 * the locale must drop out: no hub, no sitemap entry, no link from the root
 * picker. Before this, all-rejected `de` rows produced a fully indexable German
 * section whose pages promised an approval that had been denied.
 */
test('a locale with only refusals is deferred entirely (R2/AE2)', { timeout: 300_000 }, async (t) => {
  const { workdir, astroEntry } = await isolatedProject(t);

  const dataPath = path.join(workdir, 'data', 'tools.json');
  const rows = JSON.parse(await readFile(dataPath, 'utf8'));
  const probe = rows.map((row) =>
    row.locale === 'de' ? { ...row, affiliate_enrollment: 'rejected' } : row,
  );
  await writeFile(dataPath, `${JSON.stringify(probe, null, 2)}\n`);

  // The gate itself must report the deferral, not quietly drop the rows.
  const { evaluateTable, localesWithProgram, rankQualified } = await import('./validate-data.mjs');
  assert.ok(
    !localesWithProgram(probe).has('de'),
    'a locale whose every enrollment was refused still counts as having a program',
  );
  const ranked = rankQualified(evaluateTable(probe));
  assert.ok(
    !ranked.some((row) => row.locale === 'de'),
    'a refused-only locale still ranks qualified rows',
  );

  const outDir = path.join(workdir, 'dist');
  const result = spawnSync(process.execPath, [astroEntry, 'build', '--outDir', outDir], {
    cwd: workdir,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  assert.equal(result.status, 0, `astro build failed:\n${result.stdout}\n${result.stderr}`);

  // No route, no sitemap entry, no picker link — and nothing in dist/ names /de/.
  assert.equal(existsSync(path.join(outDir, 'de')), false, 'a refused-only locale still built a /de/ route');
  const sitemap = await readFile(path.join(outDir, 'sitemap-0.xml'), 'utf8').catch(() => '');
  assert.ok(!sitemap.includes('/de/'), 'the sitemap still advertises /de/');
  const rootHtml = await readFile(path.join(outDir, 'index.html'), 'utf8');
  assert.ok(!rootHtml.includes('href="/de/"'), 'the root picker still links /de/');
  assert.ok(!rootHtml.includes('hreflang="de"'), 'the root picker still advertises de as an alternate');

  // The surviving locales are untouched.
  for (const locale of ['en', 'es']) {
    assert.ok(existsSync(path.join(outDir, locale, 'index.html')), `/${locale}/ lost its hub`);
    assert.ok(sitemap.includes(`/${locale}/`), `the sitemap dropped /${locale}/`);
  }
});

/**
 * The root index and the locale hubs both make the site's one commercial claim
 * — "some outbound links here are affiliate links" — and they computed it over
 * different row sets: `/` filtered the *indexable* rows, the hubs filtered the
 * *qualified* rows. Those differ exactly when the only enrolled row sits between
 * PAGE_MIN and INDEX_MIN, which no committed row can be: every row in
 * `data/tools.json` is `pending`, so the site has no affiliate link at all and
 * both answers are `false`. Reading the table proves nothing.
 *
 * Probed with the only approved row set to a demand-60 page (`noindex` but
 * qualified). Before the fix:
 *
 *   root index claims affiliate links : false
 *   /en/ /es/ /de/ hub discloses       : true
 *
 * The front door told a visitor the site earns nothing while every page it
 * links to said otherwise. The hub answer is the correct one: an enrolled page
 * is a real page whether or not it earned indexing, and KTD8's indexable tier
 * is a crawl-budget decision, not a statement about whether the site monetizes.
 */
test('the root index and the hubs agree on whether the site monetizes (R8)', { timeout: 300_000 }, async (t) => {
  const { workdir, astroEntry } = await isolatedProject(t);

  const dataPath = path.join(workdir, 'data', 'tools.json');
  const rows = JSON.parse(await readFile(dataPath, 'utf8'));
  // `en-raycast-alternative` has demand 60: qualified (>= PAGE_MIN 10) but not
  // indexable (< INDEX_MIN 100). Enrolling it is the whole point of the probe.
  const TARGET = 'en-raycast-alternative';
  const LIVE_URL = 'https://partner.example/probe?aff=1';
  const enrolled = rows.map((row) =>
    row.id === TARGET ? { ...row, affiliate_enrollment: 'approved', affiliate_url: LIVE_URL } : row,
  );
  await writeFile(dataPath, `${JSON.stringify(enrolled, null, 2)}\n`);

  const { evaluateTable, rankQualified, siteCarriesAffiliateLink } = await import('./validate-data.mjs');
  const ranked = rankQualified(evaluateTable(enrolled));
  const target = ranked.find((row) => row.id === TARGET);
  assert.ok(target?.qualified, `${TARGET} must be qualified for this probe to mean anything`);
  assert.equal(target.indexable, false, 'the probe row must be noindex, or it tests nothing new');
  assert.equal(
    siteCarriesAffiliateLink(ranked),
    true,
    'an enrolled qualified page is enough for the site to carry an affiliate link',
  );

  const outDir = path.join(workdir, 'dist');
  const result = spawnSync(process.execPath, [astroEntry, 'build', '--outDir', outDir], {
    cwd: workdir,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  assert.equal(result.status, 0, `astro build failed:\n${result.stdout}\n${result.stderr}`);

  const rootHtml = await readFile(path.join(outDir, 'index.html'), 'utf8');
  const pageHtml = await readFile(path.join(outDir, 'en', 'raycast-alternative', 'index.html'), 'utf8');

  // The page carries the link, so the site does monetize.
  assert.match(pageHtml, /rel="sponsored nofollow"/, 'the enrolled page lost its sponsored link');
  assert.match(
    pageHtml,
    /name="robots" content="noindex/,
    'the probe row must stay noindex — this is the state under test',
  );

  // Every surface must say so, including the root index.
  assert.ok(
    rootHtml.includes(resolve('en').siteAffiliateNotice),
    'the root index denies an affiliate link the site demonstrably carries',
  );
  for (const locale of ['en', 'es', 'de']) {
    const hubHtml = await readFile(path.join(outDir, locale, 'index.html'), 'utf8');
    assert.ok(
      hubHtml.includes(resolve(locale).affiliateDisclosure),
      `/${locale}/ lost its disclosure while the root index kept one`,
    );
  }
});

/**
 * U4 step 1 turns every row's placeholder into a real tracking URL and flips
 * `affiliate_enrollment` to `approved`. That state is the site's *purpose* — R8
 * monetizes through affiliate links alone, R9's success criterion is the first
 * click — and nothing exercised it: every committed row is `pending`, so the
 * approved branch of the template had never been built. The operator's next
 * action is exactly that edit, so a bug there would ship unproven on the one
 * page state that earns money.
 *
 * This builds the approved state in isolation and asserts what must change:
 * the CTA becomes a sponsored link to the real URL, the structured data gains
 * the Offer, the pending disclosure disappears, and the affiliate disclosure
 * stays (Kinsta's literal enrollment criterion).
 */
test('approved enrollment turns the CTA into a live sponsored link (R8/U4 step 1)', { timeout: 300_000 }, async (t) => {
  const { workdir, astroEntry } = await isolatedProject(t);

  const dataPath = path.join(workdir, 'data', 'tools.json');
  const originalRows = JSON.parse(await readFile(dataPath, 'utf8'));
  const TARGET = 'en-slack-alternative';
  const LIVE_URL = 'https://clickup.partnerstack.com/awin-placeholder-astrfill?u=1';

  const approved = originalRows.map((row) =>
    row.id === TARGET ? { ...row, affiliate_enrollment: 'approved', affiliate_url: LIVE_URL } : row,
  );
  await writeFile(dataPath, `${JSON.stringify(approved, null, 2)}\n`);

  const outDir = path.join(workdir, 'dist');
  const result = spawnSync(process.execPath, [astroEntry, 'build', '--outDir', outDir], {
    cwd: workdir,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  assert.equal(result.status, 0, `astro build failed:\n${result.stdout}\n${result.stderr}`);

  const html = await readFile(path.join(outDir, 'en', 'slack-alternative', 'index.html'), 'utf8');

  // The CTA is a real anchor with the required rel, pointing at the real URL.
  const cta = html.match(/<a[^>]*href="([^"]*)"[^>]*rel="sponsored nofollow"[^>]*>\s*See the top pick/);
  assert.ok(cta, 'approved row does not render the CTA as a sponsored link');
  assert.equal(cta[1], LIVE_URL, 'the CTA must point at the enrolled tracking URL');

  // The inert-CTA marker is gone: nothing may claim the link is still pending.
  assert.doesNotMatch(html, /data-cta-state="enrollment-pending"/);
  assert.doesNotMatch(html, /Enrollment pending/);

  // Structured data may now claim the offer, and it must carry the real URL.
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, 'approved page has no JSON-LD');
  const graph = JSON.parse(ld[1])['@graph'];
  const offer = graph.find((node) => node['@type'] === 'ItemList');
  assert.ok(offer, 'approved page carries no Offer node');
  const url = offer.itemListElement[0].item.offers.url;
  assert.equal(url, LIVE_URL, 'the Offer points somewhere other than the enrolled URL');
  assert.equal(offer.itemListElement[0].item.offers.availability, 'https://schema.org/InStock');

  // The affiliate disclosure appears on a page once it carries an affiliate
  // link — required on every page that can monetize (docs/affiliate-shortlist.md,
  // Kinsta's literal criterion), and absent from a page that carries none.
  assert.match(
    html,
    /data-affiliate-disclosure/,
    'the approved page carries an affiliate link but no disclosure',
  );

  // Every page in the site now has one approved row, so the hubs and the root
  // index are entitled to their disclosure too — this is the state where the
  // site-wide claim becomes true.
  const hubHtml = await readFile(path.join(outDir, 'es', 'index.html'), 'utf8');
  assert.match(hubHtml, /data-affiliate-disclosure/, 'the /es/ hub lost its disclosure');
  const rootHtml = await readFile(path.join(outDir, 'index.html'), 'utf8');
  assert.ok(
    rootHtml.includes(resolve('en').siteAffiliateNotice),
    'the root index lost its affiliate claim',
  );

  // And the placeholder is nowhere in the output.
  assert.ok(!html.includes(`PLACEHOLDER-${TARGET}`), 'the placeholder token reached the approved page');

  // Rows that were not enrolled must be unaffected by their neighbour's state:
  // enrollment is per row, so approving one row cannot silently promote another.
  const pendingHtml = await readFile(path.join(outDir, 'es', 'slack-alternativa', 'index.html'), 'utf8');
  assert.match(pendingHtml, /data-cta-state="enrollment-pending"/, 'pending row lost its inert CTA');
  // The notice is localized, so it must not be matched as an English literal —
  // a hardcoded "Enrollment pending" here would have passed on the English page
  // and silently asserted nothing on this one.
  assert.ok(
    pendingHtml.includes(resolve('es').enrollmentPending),
    'pending row lost its localized enrollment notice',
  );
  assert.ok(!pendingHtml.includes(LIVE_URL), 'the enrolled URL leaked into another row’s page');
});
/**
 * A page must not cite another market's search volume as its own evidence.
 *
 * `demand_monthly` is measured per locale (KTD7), and the demand sentence on
 * every page renders the row's `demand_source` right beside that number. The
 * committed table cannot express the defect — every row's source happens to
 * name its own locale — so it lives in the copy-paste that adds a row: take a
 * working `en` row, translate it into Spanish, and the source string comes
 * along untouched. Probed exactly that on `es-cursor-alternativa`:
 *
 *   $ node scripts/validate-data.mjs     # exit 0, 7 qualified, es row ranked
 *   [build] 11 page(s) built in 8.80s
 *   $ grep "Fuente:" dist/es/cursor-alternativa/index.html
 *   "búsquedas al mes para esta consulta. Fuente: Google Keyword Planner,
 *    free tier, worldwide, en, fetched 2026-10-03."
 *
 * A Spanish reader told 45 English-market monthly searches, on a page whose
 * entire premise is that its numbers are verified (R1). The pre-existing
 * `every page states its own recorded demand source` assertion passed on that
 * build: a copied source echoes itself perfectly. So the gate refuses the
 * contradiction, and this test proves the build cannot produce the page at all.
 */
test('a page cannot cite another served locale\'s demand source (R1/KTD7)', { timeout: 300_000 }, async (t) => {
  const { workdir, astroEntry } = await isolatedProject(t);

  const dataPath = path.join(workdir, 'data', 'tools.json');
  const rows = JSON.parse(await readFile(dataPath, 'utf8'));

  const englishSource = 'Google Keyword Planner, free tier, worldwide, en, fetched 2026-10-03';
  const spanish = rows.find((row) => row.locale === 'es' && row.demand_source !== englishSource);
  assert.ok(spanish, 'probe needs at least one es row with its own source');

  // The copy-paste: the Spanish row keeps its number and title but adopts the
  // English row's measurement scope verbatim.
  const probe = rows.map((row) =>
    row.id === spanish.id ? { ...row, demand_source: englishSource } : row,
  );
  await writeFile(dataPath, `${JSON.stringify(probe, null, 2)}\n`);

  const outDir = path.join(workdir, 'dist');
  const result = spawnSync(process.execPath, [astroEntry, 'build', '--outDir', outDir], {
    cwd: workdir,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production' },
  });

  // The build must fail, and it must say which row and which locale.
  assert.notEqual(
    result.status,
    0,
    `astro build accepted a row citing another locale's demand source:\n${result.stdout}`,
  );
  const output = `${result.stdout}${result.stderr}`;
  assert.match(output, /demand_source" names locale "en" but the row is locale "es"/);

  // And nothing was published from the batch it refused.
  assert.equal(
    existsSync(path.join(outDir, spanish.slug, 'index.html')),
    false,
    'the contradicted row was published anyway',
  );

  // With its own source restored the same row builds, so the gate refuses the
  // contradiction and not the locale.
  const restored = rows.map((row) => (row.id === spanish.id ? { ...row } : row));
  await writeFile(dataPath, `${JSON.stringify(restored, null, 2)}\n`);
  const fixed = spawnSync(process.execPath, [astroEntry, 'build', '--outDir', outDir], {
    cwd: workdir,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  assert.equal(fixed.status, 0, `restoring the row's own source still failed the build:\n${fixed.stdout}\n${fixed.stderr}`);
  const page = await readFile(path.join(outDir, spanish.locale, spanish.slug, 'index.html'), 'utf8');
  assert.ok(page.includes(spanish.demand_source), 'the restored page lost its own demand source');
});
