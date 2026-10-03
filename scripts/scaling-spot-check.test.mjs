import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { evaluateTable, rankQualified } from './validate-data.mjs';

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

test('adding a qualified row yields a new URL with no template edits (R7 scaling gate)', { timeout: 300_000 }, async (t) => {
  const workdir = await mkdtemp(path.join(tmpdir(), 'astrfill-scaling-'));
  t.after(() => rm(workdir, { recursive: true, force: true }));

  // Build an isolated project copy so the gate can mutate data/tools.json and
  // run a real build without touching the working copy or its dist/.
  for (const entry of PROJECT_ENTRIES) {
    const from = path.join(repoRoot, entry);
    if (!existsSync(from)) continue;
    await cp(from, path.join(workdir, entry), { recursive: true });
  }
  const nodeModules = path.join(repoRoot, 'node_modules');
  assert.ok(existsSync(nodeModules), 'node_modules missing: run `npm ci` before the scaling check');
  await import('node:fs/promises').then((fs) => fs.symlink(nodeModules, path.join(workdir, 'node_modules'), 'dir'));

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

  const astroBin = await readFile(path.join(nodeModules, 'astro', 'package.json'), 'utf8').then(
    (pkg) => JSON.parse(pkg).bin,
  );
  assert.ok(astroBin, 'astro package.json exposes no bin entry');
  const astroEntry = path.join(nodeModules, 'astro', typeof astroBin === 'string' ? astroBin : astroBin.astro);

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