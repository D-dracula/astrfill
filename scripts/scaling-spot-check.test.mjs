import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile, symlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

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
  demand_source: 'Synthetic row added by scripts/scaling-spot-check.test.mjs (R7 gate)',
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

  // The affiliate disclosure survives enrollment — it is required on every page
  // that can monetize, approved or not (docs/affiliate-shortlist.md, Kinsta).
  assert.match(html, /data-affiliate-disclosure/);

  // And the placeholder is nowhere in the output.
  assert.ok(!html.includes(`PLACEHOLDER-${TARGET}`), 'the placeholder token reached the approved page');

  // Rows that were not enrolled must be unaffected by their neighbour's state:
  // enrollment is per row, so approving one row cannot silently promote another.
  const pendingHtml = await readFile(path.join(outDir, 'es', 'slack-alternativa', 'index.html'), 'utf8');
  assert.match(pendingHtml, /data-cta-state="enrollment-pending"/, 'pending row lost its inert CTA');
  // The notice is localized, so it must not be matched as an English literal —
  // a hardcoded "Enrollment pending" here would have passed on the English page
  // and silently asserted nothing on this one.
  const { resolve } = await import('../src/i18n/ui.mjs');
  assert.ok(
    pendingHtml.includes(resolve('es').enrollmentPending),
    'pending row lost its localized enrollment notice',
  );
  assert.ok(!pendingHtml.includes(LIVE_URL), 'the enrolled URL leaked into another row’s page');
});