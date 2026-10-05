import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CITATION_PATH_FILLER,
  INDEX_MIN,
  PAGE_MIN,
  PRICE_FIGURE,
  assertValidRows,
  citedDomains,
  demandSourceLocales,
  evaluateTable,
  isLiveAffiliateUrl,
  localesWithProgram,
  placeholderAffiliateUrl,
  qualifyRow,
  rankQualified,
  registrableDomain,
  selectSampleBatch,
  siteCarriesAffiliateLink,
  statesPriceFigure,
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
      { name: 'Tool A', url: 'https://alpha.example.com', pricing: 'Free', best_for: 'small teams' },
      { name: 'Tool B', url: 'https://beta.example.net', pricing: '$10/mo', best_for: 'larger teams' },
    ],
    faq: [
      { q: 'Is there a free tier?', a: 'Yes, Tool A has one.' },
      { q: 'Which is cheapest?', a: 'Tool A at $0.' },
    ],
    sources: [
      { label: 'Tool A pricing', url: 'https://alpha.example.com/pricing', retrieved: '2026-10-03' },
      // `picks[1].pricing` is "$10/mo", so this row needs Tool B's own pricing
      // page cited or it fails the per-vendor price gate. It did: the fixture
      // below had every host under `example.com`, which reduces to one domain
      // and made "is this the same vendor" unanswerable — the assertions that
      // depended on it were passing for the wrong reason. A fixture has to be
      // valid under the gate it is used to test.
      { label: 'Tool B pricing', url: 'https://beta.example.net/pricing', retrieved: '2026-10-03' },
    ],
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
  real.content.sources[1].url = 'https://linear.app/pricing';
  assert.doesNotThrow(() => assertValidRows([real]));

  // Rows with no authored content have no citations to check.
  assert.doesNotThrow(() => assertValidRows([rowWith({ content: undefined })]));

  // The fence list is the inspectable contract, not an open-ended blacklist.
  assert.ok(CITATION_PATH_FILLER.includes('nonexistent'));
  assert.ok(CITATION_PATH_FILLER.includes('tbd'));
});

test('a price with no citation from that vendor is refused (R5)', () => {
  // Every page tells the reader its prices were read from the sources it lists
  // at the bottom, so a price the citation list cannot cover is a promise the
  // page does not keep. Nothing checked coverage: the shape gate above only asks
  // whether a URL is https and real, never whether it is the vendor being
  // priced. Probing `/en/granola-alternative/` — which printed three vendors'
  // prices and cited one blog post about them — is what this closes.
  //
  // The obligation is per-vendor. A third-party comparison is not the vendor's
  // price list, whatever it happens to say, so a row citing only a blog while
  // pricing three vendors fails.

  const unciteVendor = rowWith({});
  unciteVendor.content.picks[1].pricing = 'Pro 19 USD per user/month';
  // Drop Tool B's pricing page: the state is "a price whose vendor is cited
  // nowhere", which the fixture's second source would otherwise satisfy.
  unciteVendor.content.sources = unciteVendor.content.sources.filter(
    (source) => !source.url.includes('beta.example.net'),
  );
  assert.throws(
    () => assertValidRows([unciteVendor]),
    /pick "Tool B" states a price .* but no source on this page cites example\.net/,
    'a price whose vendor is nowhere in the citation list must fail validation',
  );

  // The fix is the citation, not the removal of the price — and the gate accepts
  // the `www.` form of the vendor's own domain.
  const cited = rowWith({});
  cited.content.picks[1].pricing = 'Pro 19 USD per user/month';
  cited.content.sources[1].url = 'https://www.beta.example.net/pricing';
  assert.doesNotThrow(
    () => assertValidRows([cited]),
    'adding the vendor\'s own pricing page satisfies the gate',
  );

  // Falsification: the same row must fail with *no* such citation, so the
  // passing case above is the gate working and not a fixture that validates for
  // some unrelated reason.
  assert.throws(() => assertValidRows([unciteVendor]), /cites example\.net/);

  // A pick that states no price asserts nothing a citation could support, and
  // demanding one would force filler citations — the failure this gate exists to
  // prevent. `baseRow.picks[0].pricing` is 'Free', and the committed table has
  // real rows in this state ("Self-hosted, open-source core; cost is
  // infrastructure only").
  const noPrice = rowWith({});
  noPrice.content.picks[0].pricing = 'Self-hosted, open-source core; cost is infrastructure only';
  assert.doesNotThrow(() => assertValidRows([noPrice]));

  // The www prefix is not a different vendor: a citation to
  // `www.beta.example.net` sources a pick on `beta.example.net`.
  const wwwPrefixed = rowWith({});
  wwwPrefixed.content.picks[1].pricing = '$19/user/month';
  wwwPrefixed.content.sources[0].url = 'https://www.beta.example.net/pricing';
  assert.doesNotThrow(() => assertValidRows([wwwPrefixed]));

  // A different vendor's page is not this vendor's citation, even at the same
  // price. This is the case a per-page "has enough sources" rule would pass.
  const wrongVendor = rowWith({});
  wrongVendor.content.picks[1].pricing = '$19/user/month';
  wrongVendor.content.sources = [
    { label: 'A rival, quoting the same price', url: 'https://competitor.example.org/pricing', retrieved: '2026-10-05' },
  ];
  assert.throws(() => assertValidRows([wrongVendor]), /cites example\.net/);

  // Subdomains are not a way around it either.
  const subdomain = rowWith({});
  subdomain.content.picks[1].pricing = '$19/user/month';
  subdomain.content.sources[1].url = 'https://eu.beta.example.net/pricing';
  assert.doesNotThrow(() => assertValidRows([subdomain]));

  // Rows with no authored content print no prices.
  assert.doesNotThrow(() => assertValidRows([rowWith({ content: undefined })]));
});

test('a price figure is read as currency, not as any digit (R5)', () => {
  // The discriminator between a price and a non-price figure in the table's own
  // copy. Getting this wrong in the permissive direction demands a pricing-page
  // citation for a storage allowance; getting it wrong in the strict direction
  // lets a price through uncited. Both are silent.
  const isPrice = (s) => PRICE_FIGURE.test(s);

  // Prices, in every notation the four locales actually use.
  assert.ok(isPrice('Free: 0 EUR with collaborative docs'));
  assert.ok(isPrice('Plus 4 USD/Monat mit 1 GB'));
  assert.ok(isPrice("about $10/user/month billed annually"));
  assert.ok(isPrice('Pro 8,33 USD por usuario al mes facturado anualmente'));
  assert.ok(isPrice("Microsoft's own price list puts Teams at roughly $1.60–$3.20 per user/month"));
  assert.ok(isPrice('£7 per seat'));
  // A free tier's price is still a price claim: `de/notion-alternative` states
  // Craft at "Free: 0 EUR" and must cite craft.do for it, which it does.
  assert.ok(isPrice('Free: 0 EUR mit 1500 Blöcken, 1 GB Speicher'));
  assert.ok(isPrice('ca. 19 CHF/Monat'));

  // Not prices: allowances, limits, durations, block counts. These appear
  // verbatim in the committed table.
  assert.ok(!isPrice('Free: 300 transcription minutes per month with a 30-minute cap'));
  assert.ok(!isPrice('Free: 100 MB remote storage, 10 shared channels, unlimited private channels'));
  assert.ok(!isPrice('Free up to 10 clipboard clips'));
  assert.ok(!isPrice('Free: 1500 Blöcken, 1 GB Speicher, 25 MB Medienlimit'));
  assert.ok(!isPrice('Self-hosted, open-source core; cost is infrastructure only'));
  assert.ok(!isPrice('One-time paid license'));

  // The words a currency code appears in must not be enough on their own: a
  // source label mentioning "USD" is not a price claim.
  assert.ok(!isPrice('Prices in USD'));

  assert.equal(statesPriceFigure({ pricing: '$1' }), true);
  assert.equal(statesPriceFigure({ pricing: 'Free' }), false);
  assert.equal(statesPriceFigure({}), false);
  assert.equal(statesPriceFigure(undefined), false);
});

test('registrableDomain matches a vendor across its subdomains, not across sites (R5)', () => {
  // The gate's whole adjudication is "is this the same vendor", so the reduction
  // has to survive a `www.` prefix and a country subdomain, and must not merge
  // two unrelated hosts.
  assert.equal(registrableDomain('www.microsoft.com'), 'microsoft.com');
  assert.equal(registrableDomain('microsoft.com'), 'microsoft.com');
  assert.equal(registrableDomain('WWW.MICROSOFT.COM'), 'microsoft.com');
  assert.equal(registrableDomain('eu.b.example.com'), 'example.com');
  assert.equal(registrableDomain('fathom.ai'), 'fathom.ai');
  assert.equal(registrableDomain('superhuman.com'), 'superhuman.com');
  assert.equal(registrableDomain(''), '');
  assert.equal(registrableDomain(undefined), '');
  // A trailing dot is a legal FQDN root and must not create a `com.` domain.
  assert.equal(registrableDomain('www.notion.com.'), 'notion.com');

  // The reduction is deliberately two labels plus a named list of multi-label
  // suffixes, not a public-suffix list: the gate only has to decide "is this
  // citation the vendor whose price is printed", and every real host in the
  // table reduces correctly. The documented edge is that an unknown multi-label
  // suffix (`vendor.example`) would collapse into one domain — the permissive
  // direction, which can only ever over-credit a citation, never withhold one.
  assert.equal(registrableDomain('docs.trae.ai'), 'trae.ai');
  assert.equal(registrableDomain('help.fathom.ai'), 'fathom.ai');

  // Two-label public suffixes would otherwise merge unrelated sites under the
  // suffix itself.
  assert.equal(registrableDomain('shop.example.co.uk'), 'example.co.uk');
  assert.equal(registrableDomain('blog.example.org.uk'), 'example.org.uk');
  assert.notEqual(registrableDomain('a.co.uk'), registrableDomain('b.co.uk'));

  // A single label is not a vendor host; returned as-is rather than throwing.
  assert.equal(registrableDomain('localhost'), 'localhost');

  // citedDomains reads the row's own source list, and an unparseable URL there
  // is adjudicated by the shape gate — it must not throw here.
  assert.deepEqual(
    [...citedDomains({ sources: [{ url: 'https://www.notion.com/pricing' }, { url: 'https://anytype.io/pricing/' }] })],
    ['notion.com', 'anytype.io'],
  );
  assert.deepEqual([...citedDomains({ sources: [] })], []);
  assert.deepEqual([...citedDomains(undefined)], []);
  assert.deepEqual([...citedDomains({ sources: [{ url: 'not a url' }] })], []);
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