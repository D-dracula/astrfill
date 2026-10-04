import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  INDEX_MIN,
  PAGE_MIN,
  assertValidRows,
  evaluateTable,
  isLiveAffiliateUrl,
  localesWithProgram,
  qualifyRow,
  rankQualified,
  selectSampleBatch,
} from './validate-data.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const tablePath = path.resolve(here, '..', 'data', 'tools.json');

const baseRow = {
  id: 'en-tool-need',
  locale: 'en',
  tool: 'Tool',
  tool_slug: 'tool',
  need: 'alternative',
  need_slug: 'alternative',
  slug: 'tool-alternative',
  title: 'Best Tool alternatives',
  description: 'Tool alternatives compared.',
  demand_monthly: 100,
  demand_source: 'Google Keyword Planner, free tier, en',
  affiliate_program: 'Program A',
  affiliate_program_source: 'confirmed during validation',
  affiliate_enrollment: 'approved',
  affiliate_candidates: {
    shortlist: [
      {
        program: 'Program A',
        commission: '$10 per sale',
        approval: 'manual',
        note: 'accepts comparison sites',
        apply_url: 'https://example.com/affiliates',
      },
    ],
    rejected_for_launch: [],
  },
  affiliate_url: 'https://example.com/tool',
};

function rowWith(overrides) {
  return { ...baseRow, ...overrides };
}

test('row at or above INDEX_MIN is qualified and indexable', () => {
  const row = qualifyRow(rowWith({ demand_monthly: INDEX_MIN }), true);
  assert.equal(row.qualified, true);
  assert.equal(row.indexable, true);
  assert.equal(row.excluded_reason, null);
});

test('row between PAGE_MIN and INDEX_MIN is qualified but not indexable (noindex page)', () => {
  const row = qualifyRow(rowWith({ demand_monthly: PAGE_MIN }), true);
  assert.equal(row.qualified, true);
  assert.equal(row.indexable, false);
});

test('row below PAGE_MIN is excluded with no page generated (AE1)', () => {
  const row = qualifyRow(rowWith({ demand_monthly: PAGE_MIN - 1 }), true);
  assert.equal(row.qualified, false);
  assert.equal(row.indexable, false);
  assert.match(row.excluded_reason, /below PAGE_MIN/);
});

test('row with demand but a locale lacking an affiliate program is deferred (AE2)', () => {
  const row = qualifyRow(rowWith({ demand_monthly: 5000 }), false);
  assert.equal(row.qualified, false);
  assert.equal(row.indexable, false);
  assert.match(row.excluded_reason, /no affiliate program/);
});

test('indexable requires a program even above INDEX_MIN (R2 beats R1 demand)', () => {
  const row = qualifyRow(rowWith({ demand_monthly: 90000 }), false);
  assert.equal(row.indexable, false);
});

test('language qualification is per locale across rows (R2)', () => {
  const rows = [
    rowWith({ id: 'en-a', locale: 'en', affiliate_program: 'Program A' }),
    rowWith({ id: 'de-b', locale: 'de', affiliate_program: null }),
  ];
  assert.deepEqual([...localesWithProgram(rows)], ['en']);
  const evaluated = evaluateTable(rows);
  assert.equal(evaluated[0].qualified, true);
  assert.equal(evaluated[1].qualified, false);
});

test('missing required field fails validation naming the field', () => {
  const broken = rowWith({});
  delete broken.affiliate_url;
  assert.throws(() => assertValidRows([broken]), /missing required field "affiliate_url"/);
});

test('non-integer demand_monthly fails validation naming the field', () => {
  assert.throws(
    () => assertValidRows([rowWith({ demand_monthly: 12.5 })]),
    /"demand_monthly"/,
  );
});

test('empty table is an explicit error, not an empty success', () => {
  assert.throws(() => assertValidRows([]), /empty/i);
});

test('affiliate enrollment status must be one of the three known values', () => {
  assert.throws(
    () => assertValidRows([rowWith({ affiliate_enrollment: 'maybe' })]),
    /"affiliate_enrollment"/,
  );
});

test('a locale cannot claim a program while its candidate shortlist is empty (AE2)', () => {
  assert.throws(
    () =>
      assertValidRows([
        rowWith({ affiliate_candidates: { shortlist: [], rejected_for_launch: [] } }),
      ]),
    /shortlist is empty/,
  );
  // the same row with no program claim stays valid and defers the locale
  const deferred = rowWith({
    affiliate_program: null,
    affiliate_candidates: { shortlist: [], rejected_for_launch: [] },
  });
  assert.equal(evaluateTable([deferred])[0].qualified, false);
});

test('language qualification requires a verified program, not just a name', () => {
  const named = rowWith({ affiliate_program: 'Program A', affiliate_candidates: { shortlist: [], rejected_for_launch: [] } });
  // structurally invalid, but localesWithProgram must also refuse to count it
  assert.equal(localesWithProgram([named]).size, 0);
  assert.deepEqual([...localesWithProgram([baseRow])], ['en']);
});

test('duplicate ids fail validation', () => {
  assert.throws(() => assertValidRows([baseRow, { ...baseRow }]), /duplicate id/);
});

test('a row approved for publishing must carry a real absolute affiliate URL (R8)', () => {
  // The defect this closes: `PLACEHOLDER-<id>` is a non-empty string, so it
  // passed every structural check and then shipped as a clickable sponsored CTA
  // resolving to a 404 on our own domain. Enrollment status and URL must agree.
  assert.throws(
    () =>
      assertValidRows([
        rowWith({ affiliate_enrollment: 'approved', affiliate_url: 'PLACEHOLDER-en-tool-need' }),
      ]),
    /affiliate_url/,
  );
  assert.throws(
    () =>
      assertValidRows([
        rowWith({ affiliate_enrollment: 'approved', affiliate_url: '/tool?ref=1' }),
      ]),
    /affiliate_url/,
  );
  // A live URL on an approved row is accepted.
  assert.equal(
    assertValidRows([
      rowWith({ affiliate_enrollment: 'approved', affiliate_url: 'https://program.example/?ref=1' }),
    ]),
    true,
  );
});

test('a pending row may carry only its own placeholder token or a real URL', () => {
  assert.equal(
    assertValidRows([
      rowWith({ affiliate_enrollment: 'pending', affiliate_url: 'PLACEHOLDER-en-tool-need' }),
    ]),
    true,
  );
  // Another row's placeholder token is a copy-paste error and is rejected: a
  // `startsWith('PLACEHOLDER-')` check would have accepted it.
  assert.throws(
    () =>
      assertValidRows([
        rowWith({ affiliate_enrollment: 'pending', affiliate_url: 'PLACEHOLDER-en-other-need' }),
      ]),
    /affiliate_url/,
  );
  // A real URL while still pending is legitimate (approved manually, table not
  // yet flipped) and must not be rejected.
  assert.equal(
    assertValidRows([
      rowWith({ affiliate_enrollment: 'pending', affiliate_url: 'https://program.example/?ref=1' }),
    ]),
    true,
  );
});

test('isLiveAffiliateUrl rejects placeholders and relative paths, accepts absolute URLs', () => {
  assert.equal(isLiveAffiliateUrl('https://program.example/?ref=1'), true);
  assert.equal(isLiveAffiliateUrl('http://program.example/?ref=1'), true);
  assert.equal(isLiveAffiliateUrl('PLACEHOLDER-en-tool-need'), false);
  assert.equal(isLiveAffiliateUrl('/tool?ref=1'), false);
  assert.equal(isLiveAffiliateUrl('tool?ref=1'), false);
  assert.equal(isLiveAffiliateUrl(''), false);
  assert.equal(isLiveAffiliateUrl(undefined), false);
  // Non-http schemes cannot be an affiliate click destination.
  assert.equal(isLiveAffiliateUrl('javascript:alert(1)'), false);
  assert.equal(isLiveAffiliateUrl('mailto:ops@example.com'), false);
});

test('rankQualified orders by demand descending and is deterministic', () => {
  const evaluated = [
    qualifyRow(rowWith({ id: 'a', demand_monthly: 50 }), true),
    qualifyRow(rowWith({ id: 'b', demand_monthly: 900 }), true),
    qualifyRow(rowWith({ id: 'c', demand_monthly: 5 }), true),
  ];
  assert.deepEqual(
    rankQualified(evaluated).map((r) => r.id),
    ['b', 'a'],
  );
});

test('selectSampleBatch caps the sample batch and skips excluded rows', () => {
  const rows = [
    rowWith({ id: 'high', demand_monthly: 500 }),
    rowWith({ id: 'low', demand_monthly: 1 }),
    rowWith({ id: 'mid', demand_monthly: 200 }),
  ];
  const batch = selectSampleBatch(rows, 2);
  assert.deepEqual(
    batch.map((r) => r.id),
    ['high', 'mid'],
  );
});

test('the committed sample table validates and yields a 3-5 page sample batch', async () => {
  const rows = JSON.parse(await readFile(tablePath, 'utf8'));
  const evaluated = evaluateTable(rows);
  const batch = selectSampleBatch(rows, 5);
  assert.ok(batch.length >= 3 && batch.length <= 5, `sample batch was ${batch.length}`);
  // every sample row carries an affiliate URL for R6/R8
  for (const row of batch) {
    assert.ok(row.affiliate_url.length > 0);
  }
  // the table exercises both tiers and both exclusion paths
  assert.ok(evaluated.some((r) => r.indexable));
  assert.ok(evaluated.some((r) => r.qualified && !r.indexable));
  assert.ok(evaluated.some((r) => !r.qualified));
});