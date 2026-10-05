import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CITATION_PATH_FILLER,
  INDEX_MIN,
  PAGE_MIN,
  assertValidRows,
  demandSourceLocales,
  evaluateTable,
  isLiveAffiliateUrl,
  localesWithProgram,
  placeholderAffiliateUrl,
  qualifyRow,
  rankQualified,
  selectSampleBatch,
  siteCarriesAffiliateLink,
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
  // A row above INDEX_MIN only earns indexing if it is an actual comparison
  // (R5), so the shared fixture carries authored content. Tests that are about
  // something else pass `rowWith({ content: undefined })` to drop it.
  content: {
    intro: 'Tool alternatives compared on price and onboarding.',
    picks: [
      { name: 'Tool A', url: 'https://a.example.com', pricing: 'Free', best_for: 'small teams' },
      { name: 'Tool B', url: 'https://b.example.com', pricing: '$10/mo', best_for: 'larger teams' },
    ],
    faq: [
      { q: 'Is there a free tier?', a: 'Yes, Tool A has one.' },
      { q: 'Which is cheapest?', a: 'Tool A at $0.' },
    ],
    sources: [{ label: 'Tool A pricing', url: 'https://a.example.com/pricing', retrieved: '2026-10-03' }],
  },
};

// Deep copy, not a spread: `baseRow.content` holds nested arrays of objects, and
// a test that mutates `row.content.picks[0].url` on a shallow copy corrupts the
// shared fixture for every test that runs after it. Two gates in this file were
// found by a fixture asserting something its neighbour had already rewritten.
//
// Semantics are otherwise identical to the old spread, which matters:
// `assertValidRows` checks key *presence* (`field in row`), so
// `affiliate_program: null` — how a fixture says "this locale has no program" —
// must stay a present key holding null, never a deleted one.
function rowWith(overrides = {}) {
  const row = structuredClone(baseRow);
  for (const [key, value] of Object.entries(overrides ?? {})) {
    row[key] = structuredClone(value);
  }
  return row;
}

test('row at or above INDEX_MIN is qualified and indexable', () => {
  const row = qualifyRow(rowWith({ demand_monthly: INDEX_MIN }), true);
  assert.equal(row.qualified, true);
  assert.equal(row.indexable, true);
  assert.equal(row.excluded_reason, null);
});

test('row with demand but no authored content is not indexable (R5)', () => {
  // The schema makes `content` optional — a row qualifies on demand alone and is
  // authored later. Until it is authored the page is a title and a demand
  // sentence, so it must stay out of the sitemap rather than advertise a
  // comparison it does not contain.
  const row = qualifyRow(rowWith({ content: undefined }), true);
  assert.equal(row.qualified, true, 'PAGE_MIN still earns the page');
  assert.equal(row.has_content, false);
  assert.equal(row.indexable, false, 'an unauthored page must not be indexable');
  assert.match(row.excluded_reason, /no authored content/);

  const authored = qualifyRow(rowWith(), true);
  assert.equal(authored.has_content, true);
  assert.equal(authored.indexable, true);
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
    // German demand is measured for the German market (KTD7), so this row
    // cannot inherit the shared `en` source the way it used to.
    rowWith({
      id: 'de-b',
      locale: 'de',
      demand_source: 'Google Keyword Planner, free tier, de',
      affiliate_program: null,
    }),
  ];
  assert.deepEqual([...localesWithProgram(rows)], ['en']);
  const evaluated = evaluateTable(rows);
  assert.equal(evaluated[0].qualified, true);
  assert.equal(evaluated[1].qualified, false);
});

/** A refused enrollment on a distinct `[tool x need]` pair, so the fixtures
 * produce real routes — two rows sharing a slug collapse into one page, which
 * the route-identity gate (correctly) refuses. */
// `locale` is threaded through so `demand_source` can name the row's own
// market: KTD7 measures per locale, and the gate now refuses a source that names
// another one — or none. These fixtures were themselves the defect.
// `demand` is threaded for the same reason: two rows in one locale carrying one
// figure is a copy-paste, and the shared `baseRow` default made every pair of
// same-locale fixtures collide.
const rejectedRow = (id, tool, locale, demand) => ({
  id,
  tool,
  locale,
  tool_slug: tool,
  slug: `${tool}-alternative`,
  demand_monthly: demand,
  demand_source: `Google Keyword Planner, free tier, ${locale}`,
  affiliate_enrollment: 'rejected',
  affiliate_url: placeholderAffiliateUrl(id),
});

test('a locale whose every enrollment was rejected is deferred under R2 (AE2)', () => {
  // The state U4 step 1 exists to produce: the operator applies, the program says
  // no. `affiliate_program` is still set — the program was found and read — so a
  // gate that reads only the program claim keeps serving the language. Probe:
  // flipping every `de` row to `rejected` still built `/de/`, put it in the
  // sitemap with indexable pages, and told readers the referral link "activates
  // once the affiliate account is approved" — an approval that had been denied.
  const allRejected = [
    // The fixture row is `approved` with a live URL, so a rejection has to
    // replace both halves of the pair — enrollment status and URL are one
    // decision, which is exactly what the second test asserts.
    rowWith({ ...rejectedRow('de-a', 'alpha', 'de', 400) }),
    rowWith({ ...rejectedRow('de-b', 'beta', 'de', 250) }),
  ];
  assert.deepEqual([...localesWithProgram(allRejected)], [], 'a fully rejected locale must not qualify');
  const evaluated = evaluateTable(allRejected);
  for (const row of evaluated) {
    assert.equal(row.qualified, false);
    assert.match(row.excluded_reason, /no affiliate program/);
  }

  // One surviving row is enough: R2 is per language, and a refusal on one
  // application is not a verdict on the next.
  const partial = [
    rowWith({ ...rejectedRow('de-a', 'alpha', 'de', 400) }),
    rowWith({
      id: 'de-b',
      locale: 'de',
      tool: 'Beta',
      tool_slug: 'beta',
      slug: 'beta-alternative',
      demand_monthly: 250,
      demand_source: 'Google Keyword Planner, free tier, de',
      affiliate_enrollment: 'pending',
    }),
  ];
  assert.deepEqual([...localesWithProgram(partial)], ['de']);

  // And the refusal is still carried per row, so the page can say what happened.
  const flags = evaluateTable(partial);
  assert.equal(flags[0].qualified, true, 'a rejected row in a serving locale still earns its page');
  assert.equal(flags[0].indexable, true);
});

test('a rejected row may not hold the live URL it was refused for', () => {
  // `affiliateLive` in the template keys off the URL alone, so this combination
  // rendered a working `rel="sponsored"` CTA and an `Offer` node for a program
  // that pays nothing. Status and URL fitness are one decision.
  assert.throws(
    () =>
      assertValidRows([
        rowWith({
          affiliate_enrollment: 'rejected',
          affiliate_url: 'https://program.example/?ref=1',
        }),
      ]),
    /must not be a live URL when affiliate_enrollment is "rejected"/,
  );
  // Its own placeholder token is still fine: an inert CTA with an honest notice.
  assert.equal(
    assertValidRows([
      rowWith({
        affiliate_enrollment: 'rejected',
        affiliate_url: placeholderAffiliateUrl('en-tool-need'),
      }),
    ]),
    true,
  );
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

test('two rows producing the same route fail validation (R4/AE1)', () => {
  // Distinct ids, distinct demand, distinct authored content — one URL. Nothing
  // in the data catches it: `getStaticPaths` returns both, Astro drops one as a
  // route conflict with a WARN and exits 0, and the AE1 assertion resolves both
  // rows to the same file so it passes. A qualified row that never reaches a
  // page is a page the demand gate promised and the batch does not ship.
  assert.throws(
    () =>
      assertValidRows([
        baseRow,
        rowWith({
          id: 'en-tool-need-second',
          demand_monthly: 250,
          title: 'A second page at the same URL',
          // A different placeholder token, so the failure cannot be mistaken for
          // the affiliate-url check.
          affiliate_url: 'PLACEHOLDER-en-tool-need-second',
        }),
      ]),
    /duplicate route "\/en\/tool-alternative\/"/,
  );

  // The same slug in a different locale is a different page, and must pass:
  // the route is locale-prefixed (KTD4).
  assert.equal(
    assertValidRows([
      baseRow,
      rowWith({
        id: 'es-tool-alternative',
        locale: 'es',
        slug: 'tool-alternativa',
        need: 'alternativa',
        need_slug: 'alternativa',
        // The Spanish page's evidence is measured for the Spanish market
        // (KTD7); the shared fixture's source names `en`.
        demand_source: 'Google Keyword Planner, free tier, es',
        // Approved rows carry a live URL, not a placeholder token.
        affiliate_url: 'https://partner.example/aff?to=tool',
      }),
    ]),
    true,
  );
});

test('slug must be tool_slug + need_slug so the [tool × need] route holds (R4/KTD4)', () => {
  // `slug` is what the route is built from, while hreflang clusters and sibling
  // links are matched on `tool_slug`. A drifted slug builds a page whose URL no
  // longer implies its own tool and need, outside the cluster its key names.
  assert.throws(
    () => assertValidRows([rowWith({ slug: 'tool-alternatives' })]),
    /field "slug" must be "tool-alternative"/,
  );
  // The accepted form passes.
  assert.equal(assertValidRows([rowWith({ slug: 'tool-alternative' })]), true);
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
  // Each fixture is a distinct `[tool × need]` pair, i.e. a distinct route.
  // Varying only `id`/`demand_monthly` produced three rows that all render
  // `/en/tool-alternative/` — the shape the route-identity gate now rejects, and
  // which the build silently collapsed into one page.
  const rows = [
    rowWith({
      id: 'high',
      demand_monthly: 500,
      tool_slug: 'tool',
      slug: 'tool-alternative',
      affiliate_url: 'https://partner.example/aff?to=tool',
    }),
    rowWith({
      id: 'low',
      demand_monthly: 1,
      tool_slug: 'other',
      slug: 'other-alternative',
      affiliate_url: 'https://partner.example/aff?to=other',
    }),
    rowWith({
      id: 'mid',
      demand_monthly: 200,
      tool_slug: 'third',
      slug: 'third-alternative',
      affiliate_url: 'https://partner.example/aff?to=third',
    }),
  ];
  const batch = selectSampleBatch(rows, 2);
  assert.deepEqual(
    batch.map((r) => r.id),
    ['high', 'mid'],
  );
});

test('siteCarriesAffiliateLink asks about pages, not about indexing (R8/KTD8)', () => {
  // The predicate three surfaces used to compute separately. A qualified row
  // between PAGE_MIN and INDEX_MIN produces a real page with a real affiliate
  // link — it simply is not indexable — so the site does monetize and must say
  // so. The root index used to filter `indexable` and contradicted every hub.
  const enrolledNoindex = evaluateTable([
    rowWith({
      id: 'thin',
      demand_monthly: 60,
      tool_slug: 'thin',
      slug: 'thin-alternative',
      content: undefined,
    }),
  ]);
  assert.equal(siteCarriesAffiliateLink(enrolledNoindex), true);

  // An un-enrolled row is not an affiliate link however indexable it is.
  const pending = evaluateTable([rowWith({ id: 'pending', affiliate_enrollment: 'pending', affiliate_url: placeholderAffiliateUrl('pending') })]);
  assert.equal(siteCarriesAffiliateLink(pending), false);

  // Nor is an enrolled row that never produced a page (below PAGE_MIN).
  const excluded = evaluateTable([
    rowWith({ id: 'tiny', demand_monthly: 2, tool_slug: 'tiny', slug: 'tiny-alternative' }),
  ]);
  assert.equal(siteCarriesAffiliateLink(excluded), false);

  // A row enrolled in a locale the gate defers produces no page, so it cannot
    // put a link in front of a reader. `nl` is not served, so the source names no
    // served locale at all and the KTD7 check fires before the R2 one does —
    // either way the row cannot qualify.
    const deferred = evaluateTable([
      rowWith({
        id: 'nl',
        locale: 'nl',
        slug: 'tool-alternative',
        demand_source: 'Google Keyword Planner, free tier, nl',
        affiliate_program: null,
        affiliate_candidates: { shortlist: [], rejected_for_launch: [] },
      }),
    ]);
    assert.equal(siteCarriesAffiliateLink(deferred), false);
});

test('a demand_source that names another served locale is refused (R1/KTD7)', () => {
  // The state this closes is the copy-paste: an `en` row's source string
  // pasted onto the `es` row. `demand_monthly` is measured per locale (KTD7)
  // and the page renders it beside this source, so the mismatch ships a
  // Spanish page advertising English-market volume as its own evidence. The
  // committed table cannot express it — every row's source names its own
  // locale — so it has to be provoked.
  const spanishClaimingEnglish = [
    rowWith({ id: 'es-a', locale: 'es', slug: 'tool-alternative' }),
    rowWith({
      id: 'en-a',
      locale: 'en',
      tool_slug: 'other',
      slug: 'other-alternative',
      demand_source: 'Google Keyword Planner, free tier, worldwide, en, fetched 2026-10-03',
    }),
  ];
  assert.throws(
    () => assertValidRows(spanishClaimingEnglish),
    /demand_source" names locale "en" but the row is locale "es"/,
    'a row citing another served locale\'s demand source must fail validation',
  );

  // Each row's own source still validates — the check is a contradiction
  // check, not a demand for a particular source format. Note the Spanish row
  // above inherits the shared fixture's `en` source, which is why it fails;
  // give it its own and the same two rows validate.
  spanishClaimingEnglish[0].demand_source =
    'Google Keyword Planner, free tier, worldwide, es, fetched 2026-10-03';
  assert.equal(evaluateTable(spanishClaimingEnglish).length, 2);
});

test('a demand_source that names no market at all is refused (R1/KTD7)', () => {
  // The same defect with the citation removed: the page prints "N searches per
  // month" beside a source that never says whose demand it is, so the reader
  // cannot tell an English figure from a Spanish one. The committed table cannot
  // express it — every row names its own locale — so it is provoked here.
  const unattributed = [
    rowWith({ id: 'es-a', locale: 'es', slug: 'tool-alternative', demand_source: 'Internal research, no keyword tool' }),
  ];
  assert.throws(
    () => assertValidRows(unattributed),
    /demand_source" names no served locale/,
    'a demand figure with no market named must fail validation',
  );

  // Give the same row a source that names its own market and it validates: the
  // check demands attribution, not one particular wording.
  unattributed[0].demand_source = 'Google Keyword Planner, free tier, worldwide, es, fetched 2026-10-03';
  assert.equal(evaluateTable(unattributed).length, 1);
});

test('two rows in one locale claiming the same demand figure are refused (R1/KTD7)', () => {
  // The state this closes is the number, where the two preceding gates check the
  // source. KTD7 sources each figure from its own Keyword Planner query per
  // `[tool × need]` template, so an exact repeat inside one locale means one of
  // the two numbers was copied. Probe: moving `en/slack-alternative`'s 18,100
  // onto `es/cursor-alternativa` left that row's `es` source string perfectly
  // valid, so every attribution check passed while the Spanish page advertised
  // an English query's volume as its own. The committed table cannot express it —
  // every locale's figures happen to differ — so it is provoked here.
  const copied = [
    rowWith({ id: 'es-a', locale: 'es', tool_slug: 'alpha', slug: 'alpha-alternative', demand_monthly: 18_100, demand_source: 'Google Keyword Planner, free tier, worldwide, es, fetched 2026-10-03' }),
    rowWith({ id: 'es-b', locale: 'es', tool_slug: 'beta', slug: 'beta-alternative', demand_monthly: 18_100, demand_source: 'Google Keyword Planner, free tier, worldwide, es, fetched 2026-10-03' }),
  ];
  assert.throws(
    () => assertValidRows(copied),
    /demand_monthly 18100 duplicates .* within locale "es"/,
    'one figure repeated inside a locale must fail validation',
  );

  // Give the second row its own measurement and the same pair validates: the
  // check refuses a repeated number, not a locale's second row.
  copied[1].demand_monthly = 900;
  assert.equal(evaluateTable(copied).length, 2);

  // The same figure in two different locales is not a copy-paste — the two
  // templates are different queries in different markets, and coinciding demand
  // is a fact about the world, not evidence of a pasted cell.
  copied[1].locale = 'de';
  copied[1].demand_source = 'Google Keyword Planner, free tier, worldwide, de, fetched 2026-10-03';
  copied[1].demand_monthly = 18_100;
  assert.equal(evaluateTable(copied).length, 2);
});

test('demandSourceLocales reads served-locale tokens and ignores ordinary words', () => {
  const served = new Set(['en', 'es', 'de']);
  // Real committed shape: the locale is one token in a sentence of prose.
  assert.deepEqual(
    [...demandSourceLocales('Google Keyword Planner, free tier, worldwide, es, fetched 2026-10-03', served)],
    ['es'],
  );
  // `de` and `es` are also ordinary two-letter words. A source with no locale
  // token at all claims nothing, so it cannot contradict the row.
  assert.deepEqual([...demandSourceLocales('Internal research, no keyword tool', served)], []);
  // A locale the site does not serve is not adjudicated — the vocabulary comes
  // from the table, so it can only catch what the table expresses.
  assert.deepEqual([...demandSourceLocales('measured in fr', served)], []);
  assert.deepEqual([...demandSourceLocales(undefined, served)], []);
});

test('a citation a reader could never open is refused (R5)', () => {
  // The state this closes is the citation itself. R5 makes every price a claim
  // read from a vendor's own page, and the page says so in its own words. The
  // probe pointed `de/notion-alternative`'s first source and first pick at
  // `https://www.notion.com/pricing-2026-nonexistent-page` and
  // `https://anytype.io/pricing/definitely-not-a-real-plan`; all 36 build
  // assertions passed, because reachability is a network property and nothing
  // in the build looked. The site published a verifiable-looking citation to a
  // 404 while telling the reader its prices came from the sources below.
  //
  // Reachability cannot be asserted offline, but the *shape* of a citation can:
  // https, a real hostname, and no placeholder or marketing filler in the path.

  // A path fragment that says the URL was written rather than read.
  const hallucinated = rowWith({});
  hallucinated.content.sources[0].url = 'https://www.notion.com/pricing-2026-nonexistent-page';
  assert.throws(
    () => assertValidRows([hallucinated]),
    /source url .*nonexistent-page.* carries "nonexistent" in its path/,
    'a source citing a page that cannot exist must fail validation',
  );

  // The same shape on a pick: the reader is sent to a dead plan page.
  const deadPick = rowWith({});
  deadPick.content.picks[0].url = 'https://anytype.io/pricing/definitely-not-a-real-plan';
  assert.throws(
    () => assertValidRows([deadPick]),
    /pick url .*definitely-not-a-real-plan.* carries "definitely-not" in its path/,
    'a pick pointing at a fabricated plan page must fail validation',
  );

  // A citation the vendor cannot serve over: plain http, and a reserved host.
  const insecure = rowWith({});
  insecure.content.sources[0].url = 'http://a.example.com/pricing';
  assert.throws(() => assertValidRows([insecure]), /must be https/);

  const reserved = rowWith({});
  reserved.content.sources[0].url = 'https://a.example/pricing';
  assert.throws(() => assertValidRows([reserved]), /not a real vendor domain/);

  // Real vendor-shaped citations validate: the check refuses a dead or
  // fabricated citation, not an authored one. A vendor page may legitimately
  // contain any of these words in its path, so a deep real path must survive.
  const real = rowWith({});
  real.content.picks[0].url = 'https://www.notion.com/pricing';
  real.content.picks[1].url = 'https://linear.app/pricing#plans';
  real.content.sources[0].url = 'https://www.notion.com/help/pricing-changes';
  assert.doesNotThrow(() => assertValidRows([real]));

  // Rows with no authored content have no citations to check.
  assert.doesNotThrow(() => assertValidRows([rowWith({ content: undefined })]));

  // The fence list is the inspectable contract, not an open-ended blacklist.
  assert.ok(CITATION_PATH_FILLER.includes('nonexistent'));
  assert.ok(CITATION_PATH_FILLER.includes('tbd'));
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