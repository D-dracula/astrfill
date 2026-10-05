#!/usr/bin/env node
/**
 * Demand-validation gate (R1/R2, KTD5, KTD7, KTD8).
 *
 * Pure functions over the tools data table: no I/O in the logic, so
 * `node --test` exercises them directly. Running the file as a script prints
 * the ranked qualified set and exits 0/1.
 *
 *   qualified  = demand_monthly >= PAGE_MIN   && the row's locale has an affiliate program
 *   indexable  = demand_monthly >= INDEX_MIN
 *
 * Both constants are tuned per batch as niche data accumulates (KTD7).
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/**
 * @typedef {object} AffiliateCandidate
 * @property {string} program
 * @property {string} commission
 * @property {string} approval
 * @property {string} note
 * @property {string} apply_url
 */

/**
 * @typedef {object} RejectedProgram
 * @property {string} program
 * @property {string} reason
 */

/**
 * One row of `data/tools.json` (see `src/content.config.ts` for the schema).
 * @typedef {object} ToolRow
 * @property {string} id
 * @property {string} locale
 * @property {string} tool
 * @property {string} tool_slug
 * @property {string} need
 * @property {string} need_slug
 * @property {string} slug
 * @property {string} title
 * @property {string} description
 * @property {number} demand_monthly
 * @property {string} demand_source
 * @property {string | null} affiliate_program
 * @property {string} affiliate_program_source
 * @property {'pending' | 'approved' | 'rejected'} affiliate_enrollment
 * @property {{ shortlist: AffiliateCandidate[], rejected_for_launch: RejectedProgram[] }} affiliate_candidates
 * @property {string} affiliate_url
 */

/**
 * Authored comparison copy for a page (written by Hermes, per R5). Optional:
 * a row qualifies on demand alone and is authored separately.
 * @typedef {object} PageContent
 * @property {string} intro
 * @property {{ name: string, url: string, pricing: string, best_for: string }[]} picks
 * @property {{ q: string, a: string }[]} faq
 * @property {{ label: string, url: string, retrieved: string }[]} sources
 */

/**
 * A row after the gate has run (KTD8): the source row plus its flags.
 * @typedef {ToolRow & {
 *   has_program: boolean,
 *   has_content: boolean,
 *   qualified: boolean,
 *   indexable: boolean,
 *   excluded_reason: string | null,
 *   content?: PageContent,
 * }} EvaluatedRow
 */

export const PAGE_MIN = 10;
export const INDEX_MIN = 100;

/**
 * Is `affiliate_url` a real, absolute http(s) URL?
 *
 * Until enrollment is approved a row carries the token `PLACEHOLDER-<id>` in
 * `affiliate_url`. That token is a non-empty string, so it satisfied every
 * "affiliate_url is a non-empty string" check and then shipped: the template
 * rendered it as a clickable `rel="sponsored"` CTA whose relative href resolved
 * to `https://<site>/<locale>/<slug>/PLACEHOLDER-<id>` — a 404 on our own
 * domain — and `Seo.astro` put the same string in an `Offer.url` with
 * `availability: InStock`. A page may only render an affiliate CTA, and
 * structured data may only claim an offer, when the destination actually
 * exists. This predicate is the single definition of "exists" and both the
 * template and the assertions import it, so the three cannot drift apart.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isLiveAffiliateUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') return false;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:' || parsed.protocol === 'http:';
}

/** The placeholder token a not-yet-enrolled row carries, derived from its id. */
export function placeholderAffiliateUrl(id) {
  return `PLACEHOLDER-${id}`;
}

/**
 * Which locales a `demand_source` string claims to have measured.
 *
 * KTD7: `demand_monthly` is "monthly average searches **for its locale**", and
 * the page renders that number next to this source as its evidence — the
 * Spanish page said "45 búsquedas al mes para esta consulta. Fuente: Google
 * Keyword Planner, free tier, worldwide, en". A page asserting a demand figure
 * for one market while citing the measurement scope of another is the same
 * defect as citing a different tool's numbers, which the demand sentence used
 * to do and `every page states its own recorded demand source` was written to
 * catch. That assertion only checked the page echoed *its own row's* string;
 * it never checked the string was about the page's language, so a copy-paste
 * satisfied it.
 *
 * Only tokens that are locales the site actually serves count as a claim. A
 * two-letter English word ("de", "es", "it") is common in prose and in tool
 * names, so treating every `[a-z]{2}` token as a locale would fire on ordinary
 * sentences. Restricting the vocabulary to the table's own locales keeps the
 * predicate decidable from the table alone, and a source naming a locale the
 * site does not serve is not a contradiction this function can adjudicate.
 *
 * @param {unknown} source the row's `demand_source`
 * @param {Set<string>} servedLocales locales present in the table
 * @returns {Set<string>} the served locales the source names
 */
export function demandSourceLocales(source, servedLocales) {
  const claimed = new Set();
  if (typeof source !== 'string') return claimed;
  for (const token of source.toLowerCase().split(/[^a-z]+/)) {
    if (servedLocales.has(token)) claimed.add(token);
  }
  return claimed;
}

/**
 * Path fragments that appear in a real vendor URL essentially never, and are the
 * signature of a citation that was written rather than read: "nonexistent",
 * "definitely-not", "todo", "tbd". Kept as data so the rule is inspectable and
 * so the fixtures below can name the same words.
 */
export const CITATION_PATH_FILLER = [
  'nonexistent',
  'definitely-not',
  'not-a-real',
  'example.com',
  'todo',
  'tbd',
  'placeholder',
  'xxx',
];

/**
 * A price figure, in any of the forms the table's own copy uses: `€12`,
 * `$1.60–$3.20`, `12 EUR`, `8,33 USD`, `15 USD por usuario al mes`.
 *
 * Deliberately about *currency*, not about digits. A pick's `pricing` field is
 * full of legitimate figures that are not prices — "300 transcription minutes",
 * "100 MB remote storage", "up to 10 clipboard clips", "1500 Blöcken" — and a
 * check that fired on any digit would demand a pricing-page citation for a
 * storage allowance.
 */
export const PRICE_FIGURE = /(?:[$€£]\s*\d)|(?:\d[\d.,]*\s*(?:USD|EUR|GBP|CHF)\b)/i;

/**
 * Second-level suffixes under which the registrable domain is the *last three*
 * labels. Without these, `bbc.co.uk/pricing` and `shop.co.uk/pricing` would both
 * reduce to `co.uk` and a citation to one would appear to source the other.
 */
const MULTI_LABEL_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'com.au',
  'net.au',
  'org.au',
  'co.nz',
  'co.jp',
  'com.br',
  'com.mx',
  'co.za',
  'com.tr',
  'com.sg',
  'co.in',
]);

/**
 * The registrable domain of a hostname: `www.microsoft.com` → `microsoft.com`.
 *
 * @param {unknown} host
 * @returns {string} the reduced domain, or the lowercased host when it has
 *   fewer than two labels (never a real vendor host, but the caller must not
 *   throw on a malformed fixture either).
 */
export function registrableDomain(host) {
  if (typeof host !== 'string' || host.trim() === '') return '';
  const labels = host.trim().toLowerCase().replace(/\.$/, '').split('.');
  if (labels.length < 2) return labels.join('.');
  const lastTwo = labels.slice(-2).join('.');
  if (MULTI_LABEL_SUFFIXES.has(lastTwo) && labels.length >= 3) {
    return labels.slice(-3).join('.');
  }
  return lastTwo;
}

/**
 * The vendor domains a row actually cites in its own `sources` list.
 * @param {PageContent} content
 * @returns {Set<string>}
 */
export function citedDomains(content) {
  const domains = new Set();
  for (const source of content?.sources ?? []) {
    try {
      const domain = registrableDomain(new URL(source.url).hostname);
      if (domain) domains.add(domain);
    } catch {
      // Shape is adjudicated elsewhere (the https/hostname gate above); an
      // unparseable URL here must not mask a missing citation.
    }
  }
  return domains;
}

/**
 * Does this pick state a price figure?
 * @param {{ pricing?: unknown }} pick
 * @returns {boolean}
 */
export function statesPriceFigure(pick) {
  return typeof pick?.pricing === 'string' && PRICE_FIGURE.test(pick.pricing);
}

const REQUIRED_FIELDS = [
  'id',
  'locale',
  'tool',
  'tool_slug',
  'need',
  'need_slug',
  'slug',
  'title',
  'description',
  'demand_monthly',
  'demand_source',
  'affiliate_program',
  'affiliate_program_source',
  'affiliate_enrollment',
  'affiliate_candidates',
  'affiliate_url',
];

const SLUG_FIELDS = ['tool_slug', 'need_slug'];
const SLUG_PATTERN = /^[a-z0-9-]+$/;

/**
 /**
  * Which locales have at least one verified affiliate program (R2).
  *
  * R2 admits a language only when "an affiliate program accepting that language
  * exists". `affiliate_program` + a non-empty shortlist establish that a program
  * was *found*; `affiliate_enrollment` records what happened when the application
  * was actually submitted, and `rejected` is the program saying no.
  *
  * Those were conflated. A locale whose every row had been rejected — the exact
  * state U4 step 1 exists to produce, when the first application is refused —
  * still qualified, still emitted a hub, still landed in the sitemap with
  * indexable pages, and each page told the reader the referral link "activates
  * once the affiliate account is approved". A refusal had been rendered as an
  * application still in progress. So a locale now needs at least one row that is
  * not `rejected`: a rejection is evidence the program does not accept us, and
  * with nothing else on record the language is deferred under R2/AE2 rather than
  * published as if it had been accepted.
  *
  * A *partially* rejected locale still qualifies — R2 is per language, and one
  * refusal does not speak for the next application. Per-row status stays where it
  * belongs: `affiliate_enrollment` on the row, and the page renders a truthful
  * notice for it.
  *
 * @param {ToolRow[]} rows
 * @returns {Set<string>}
 */
export function localesWithProgram(rows) {
  // Per locale: does *any* row still claim a verified program whose enrollment is
  // not a refusal? Only `pending` and `approved` land in `claiming`, so a locale
  // whose every claiming row was rejected never enters it and is deferred. One
  // refusal does not revoke a locale whose other rows are still pending or
  // approved — R2 is per language, not per application.
  const claiming = new Set();
  for (const row of rows) {
    const hasProgram =
      typeof row.affiliate_program === 'string' && row.affiliate_program.trim() !== '';
    const hasShortlist = Array.isArray(row.affiliate_candidates?.shortlist)
      ? row.affiliate_candidates.shortlist.length > 0
      : false;
    if (!hasProgram || !hasShortlist) continue;
    if (row.affiliate_enrollment !== 'rejected') {
      claiming.add(row.locale);
    }
  }
  return claiming;
}

/**
 * Throws on the first structural problem, naming the offending field (AE1/U2 scenario 5).
 * @param {ToolRow[]} rows
 * @returns {boolean}
 */
export function assertValidRows(rows) {
  if (!Array.isArray(rows)) {
    throw new Error('data table must be an array of rows');
  }
  if (rows.length === 0) {
    throw new Error('data table is empty: nothing to validate, refusing to pass an empty batch');
  }

  const seenIds = new Set();
  /*
   * Demand figures already seen, keyed by locale. Two rows in one locale
   * carrying the same number is a copy-paste, not a measurement: KTD7 sources each
   * figure from a separate Keyword Planner query per `[tool × need]` template, and
   * the probe confirms the shape — moving `en/slack-alternative`'s 18,100 onto
   * `es/cursor-alternativa` kept a perfectly valid `es` source string, so every
   * attribution check passed while the Spanish page advertised an English query's
   * volume as its own. Attribution checks the source; this checks the number.
   */
  const seenDemand = new Map();
  /*
   * The locales the site serves, resolved once from the table so the
   * demand-source check below needs no hardcoded vocabulary.
   */
  const servedLocales = new Set(
    rows.filter((row) => row && typeof row === 'object').map((row) => row.locale),
  );
  for (const locale of servedLocales) {
    if (typeof locale !== 'string' || locale.trim() === '') {
      throw new Error('field "locale" must be a non-empty string on every row');
    }
  }
  /*
   * Route identity is `locale + slug`, not `id` (KTD4). Two rows can carry
   * different ids and still land on the same URL, and nothing downstream notices:
   * `getStaticPaths` returns both, Astro resolves the collision as a route
   * conflict and drops one with a WARN, and the two rows' content is silently
   * merged into whichever file won. Verified on a probe row duplicating
   * `en-raycast-alternative`: the build reported
   *
   *   [WARN] Could not render `/en/raycast-alternative` from route
   *   `/[locale]/[...slug]` as it conflicts with higher priority route
   *
   * and still exited 0 with "11 page(s) built". The AE1 assertion
   * ("a URL for every qualified row") passed anyway, because both rows resolve
   * to the same file — it counts files, not rows, so page loss is invisible to
   * it. R4 says a qualified row earns a page; a table where two qualified rows
   * silently become one is a batch that publishes less than the gate approved,
   * which is exactly the failure the gate exists to prevent (AE1).
   *
   * Keyed on the rendered path rather than on `locale`+`tool_slug`+`need_slug`,
   * because the route is what `slug` produces: two rows can carry different
   * tool/need slugs and still collide if `slug` repeats, and a mismatched `slug`
   * is checked separately below.
   */
  const seenRoutes = new Map();
  rows.forEach((row, index) => {
    const at = `row ${index}`;
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`${at}: must be an object`);
    }
    for (const field of REQUIRED_FIELDS) {
      if (!(field in row)) {
        throw new Error(`${at}: missing required field "${field}"`);
      }
      const value = row[field];
      if (field === 'demand_monthly') {
        continue; // checked as an integer below
      }
      if (field === 'affiliate_enrollment') {
        if (!['pending', 'approved', 'rejected'].includes(value)) {
          throw new Error(`${at}: field "affiliate_enrollment" must be pending|approved|rejected`);
        }
        continue;
      }
      if (field === 'affiliate_candidates') {
        if (value === null || typeof value !== 'object') {
          throw new Error(`${at}: field "affiliate_candidates" must be an object`);
        }
        if (!Array.isArray(value.shortlist)) {
          throw new Error(`${at}: field "affiliate_candidates.shortlist" must be an array`);
        }
        // A row may only carry an empty shortlist when its language has no
        // verified program at all (the R2 deferral case).
        if (value.shortlist.length === 0 && typeof row.affiliate_program === 'string' && row.affiliate_program.trim() !== '') {
          throw new Error(`${at}: affiliate_candidates.shortlist is empty but affiliate_program is set`);
        }
        if (!Array.isArray(value.rejected_for_launch)) {
          throw new Error(`${at}: field "affiliate_candidates.rejected_for_launch" must be an array`);
        }
        for (const candidate of value.shortlist) {
          for (const key of ['program', 'commission', 'approval', 'note', 'apply_url']) {
            if (typeof candidate?.[key] !== 'string' || candidate[key].trim() === '') {
              throw new Error(`${at}: affiliate_candidates.shortlist entry missing "${key}"`);
            }
          }
        }
        continue;
      }
      if (field === 'affiliate_program') {
        if (value !== null && typeof value !== 'string') {
          throw new Error(`${at}: field "affiliate_program" must be a string or null`);
        }
        continue;
      }
      if (typeof value !== 'string' || value.trim() === '') {
        throw new Error(`${at}: field "${field}" must be a non-empty string`);
      }
    }
    if (!Number.isInteger(row.demand_monthly) || row.demand_monthly < 0) {
      throw new Error(`${at}: field "demand_monthly" must be a non-negative integer`);
    }
    /*
     * The evidence a page shows must be about the market the page is for.
     * `demand_monthly` is per-locale by definition (KTD7) and the template
     * renders it beside `demand_source`, so a source that names a *different*
     * served locale makes the page's one evidentiary sentence false: the
     * Spanish page at /es/cursor-alternativa/ published "45 búsquedas al mes
     * para esta consulta. Fuente: Google Keyword Planner, free tier, worldwide,
     * en" — an English-market figure advertised to Spanish readers. Nothing
     * caught it. The build assertion only checked the page echoed its own
     * row's string, so a copy-pasted source satisfied it perfectly, and the
     * committed table cannot express the defect because every row's source
     * happens to name its own locale.
     */
    const named = demandSourceLocales(row.demand_source, servedLocales);
    for (const claimed of named) {
      if (claimed !== String(row.locale).toLowerCase()) {
        throw new Error(
          `${at}: field "demand_source" names locale "${claimed}" but the row is locale "${row.locale}" ` +
            `(got "${row.demand_source}") — demand_monthly is measured per locale (KTD7), so this page would ` +
            'advertise another market\'s search volume as its own evidence',
        );
      }
    }
    // A demand_source that names no market at all leaves the number unattributed:
    // the page prints it beside "N searches per month" and the reader cannot tell
    // whose demand it is. This is the same defect as citing another locale, with
    // no locale cited. The committed table cannot express it — every row names
    // its own — so the check had to be probed with a source that names none.
    if (named.size === 0) {
      throw new Error(
        `${at}: field "demand_source" names no served locale (got "${row.demand_source}") — ` +
          `demand_monthly is measured per locale (KTD7), and ${row.locale}/${row.slug}/ prints it ` +
          'as a monthly search volume, so the source must say whose demand it is',
      );
    }

    // A citation that cannot exist. R5 makes every price a claim sourced to a
    // vendor's own page, and the page says so in its own words ("the prices and
    // features below come from the sources cited at the bottom of this page").
    // Nothing checked that a citation was a page a reader could open: the probe
    // pointed `de/notion-alternative`'s first source and first pick at
    // `https://www.notion.com/pricing-2026-nonexistent-page` and
    // `https://anytype.io/pricing/definitely-not-a-real-plan`, and all 36 build
    // assertions passed. The site published a verifiable-looking citation to a
    // 404 while asserting its prices were read from the vendor.
    //
    // Reachability is a network property and cannot be asserted in a build, but
    // the *shape* of a citation can be: it must be https, on a real hostname, and
    // carry no placeholder or marketing filler in its path — which is what a
    // hallucinated URL looks like.
    if (row.content) {
      const citations = [
        ...row.content.picks.map((pick) => ({ url: pick.url, kind: 'pick' })),
        ...row.content.sources.map((source) => ({ url: source.url, kind: 'source' })),
      ];
      for (const citation of citations) {
        const { url, kind } = citation;
        let parsed;
        try {
          parsed = new URL(url);
        } catch {
          throw new Error(`${at}: ${kind} url "${url}" is not a parseable absolute URL`);
        }
        if (parsed.protocol !== 'https:') {
          throw new Error(
            `${at}: ${kind} url "${url}" must be https — R5 cites the vendor's own page, and a ` +
              "plain-http citation is not the vendor's page",
          );
        }
        const host = parsed.hostname;
        if (!host.includes('.') || host.endsWith('.example') || host === 'localhost') {
          throw new Error(
            `${at}: ${kind} url "${url}" points at "${host}", which is not a real vendor domain — ` +
              "R5 cites the vendor's own pricing page, so the citation must name a host",
          );
        }
        for (const filler of CITATION_PATH_FILLER) {
          if (parsed.pathname.toLowerCase().includes(filler)) {
            throw new Error(
              `${at}: ${kind} url "${url}" carries "${filler}" in its path — that is the shape of a ` +
                'hallucinated citation, and R5 requires the vendor\'s own page',
            );
          }
        }
      }

      /*
       * A price the page cannot show its source for.
       *
       * Every page states in its own words that its prices were read from the
       * sources it lists at the bottom (`evidenceNote` in `src/i18n/ui.mjs`), and
       * R5 makes authored research the deliverable. But the citation list was
       * only ever checked for *shape* (https, real host, no filler), never for
       * whether it covers the prices printed above it. A row could therefore
       * quote a vendor's price and cite nothing from that vendor at all — the
       * page would render a number the reader is told is sourced, with no
       * citation on the page that says so.
       *
       * The committed table cannot express the defect for the rows that matter:
       * `de-notion-alternative`, `es-granola-alternative` and `es-cursor-
       * alternativa` do cite every vendor they price, so reading the table
       * proves nothing either way. The probe that found it states a price for a
       * vendor no source names — 5 of 8 authored pages do this today, led by
       * `/en/granola-alternative/`, which prints three vendors' prices and cites
       * one blog post about them:
       *
       *   /en/granola-alternative/  Fathom "roughly $15/user/month billed annually"
       *                             Otter "about $8.33/user/month billed annually"
       *                             Fireflies "about $10/user/month billed annually"
       *                             sources: granola.ai only
       *
       * The blog is a real page and its figures happen to match; the defect is
       * not that the number is wrong but that the page promises a citation and
       * ships none, so a reader who checks the price against the vendor's own
       * page — the only check that settles a pricing claim — finds nothing to
       * check. The obligation is per-vendor, not per-page: a third-party
       * comparison is not the vendor's price list, whatever it says.
       *
       * Scoped to picks whose `pricing` states a currency figure. A pick with no
       * price ("Self-hosted, open-source core; cost is infrastructure only")
       * asserts nothing a citation could support, and demanding one would force
       * filler citations — the failure mode this gate exists to prevent.
       */
      const cited = citedDomains(row.content);
      for (const pick of row.content.picks) {
        if (!statesPriceFigure(pick)) continue;
        const vendor = registrableDomain(new URL(pick.url).hostname);
        if (cited.has(vendor)) continue;
        throw new Error(
          `${at}: pick "${pick.name}" states a price (${JSON.stringify(pick.pricing.slice(0, 80))}) but no source ` +
            `on this page cites ${vendor} — the page tells the reader its prices come from the sources it lists, ` +
            `so a vendor's price must be cited from that vendor (R5). Cited domains: ${[...cited].sort().join(', ') || 'none'}`,
        );
      }
    }

    for (const field of SLUG_FIELDS) {
      if (!SLUG_PATTERN.test(row[field])) {
        throw new Error(`${at}: field "${field}" must match ${SLUG_PATTERN}`);
      }
    }
    if (seenIds.has(row.id)) {
      throw new Error(`${at}: duplicate id "${row.id}"`);
    }
    seenIds.add(row.id);

    // Route identity: `/{locale}/{slug}/` (KTD4). Reported separately from the
    // id check because the two are independent — a distinct id does not imply a
    // distinct page, and the failure is silent at build time.
    const route = `/${row.locale}/${row.slug}/`;
    if (seenRoutes.has(route)) {
      throw new Error(
        `${at}: duplicate route "${route}" — it is already produced by ${seenRoutes.get(route)}. ` +
          'Two rows with different ids still collapse into one page, so one qualified row would never be published.',
      );
    }
    seenRoutes.set(route, at);

    // Two rows in one locale with the same monthly volume is a copy-paste, not a
    // measurement. The attribution checks above cannot see it: giving
    // `es/cursor-alternativa` the English Slack figure of 18,100 left its `es`
    // source string valid, so the page advertised another query's volume while
    // every source check passed. KTD7 sources each figure from its own
    // Keyword Planner query per `[tool × need]` template, so a repeat within a
    // locale means one of the two numbers was copied.
    const demandKey = `${String(row.locale).toLowerCase()}:${row.demand_monthly}`;
    if (seenDemand.has(demandKey)) {
      throw new Error(
        `${at}: demand_monthly ${row.demand_monthly} duplicates ${seenDemand.get(demandKey)} ` +
          `within locale "${row.locale}" — each [tool × need] template is measured by its own ` +
          'Keyword Planner query (KTD7), so one of these figures was copied from the other',
      );
    }
    seenDemand.set(demandKey, at);

    // The route is generated from the `[tool × need]` template (R4, KTD4), so
    // `slug` is `tool_slug` + `need_slug` by construction. A row whose `slug`
    // drifts from it builds a page at a URL its tool and need no longer imply —
    // and because hreflang clusters and sibling links are matched on
    // `tool_slug`, that page silently drops out of the cluster its own key says
    // it belongs to. Checked here so the template's contract is enforced by the
    // gate rather than left to the next batch's copy-paste.
    const expectedSlug = `${row.tool_slug}-${row.need_slug}`;
    if (row.slug !== expectedSlug) {
      throw new Error(
        `${at}: field "slug" must be "${expectedSlug}" (tool_slug + need_slug) for the [tool × need] route (got "${row.slug}")`,
      );
    }

    /*
     * `affiliate_url` is either a real absolute URL or this row's own
     * placeholder token — nothing else. Two failure modes this closes:
     *
     *  - `approved` with a placeholder (or any non-URL) would ship a page whose
     *    only outbound monetization link 404s, while the page tells the reader
     *    the referral link is live. Enrollment status and URL must agree.
     *  - A placeholder belonging to a *different* row (e.g. a copy-paste from
     *    an earlier batch) would pass a `startsWith('PLACEHOLDER-')` check
     *    while silently mislabelling the row. Deriving the token from the id
     *    makes the placeholder self-identifying.
     */
    /*
     * A rejected row may not hold a live URL either. `affiliateLive` in the
     * template is `isLiveAffiliateUrl(affiliate_url)` with no reference to the
     * enrollment status, so a refused application carrying the URL it was
     * refused *for* would render a working `rel="sponsored"` CTA and an
     * `Offer` node for a program that pays us nothing — the site would
     * monetizing through a link it has been told does not exist. Enrollment
     * status and the URL's fitness to be rendered are one decision.
     */
    if (row.affiliate_enrollment === 'rejected' && isLiveAffiliateUrl(row.affiliate_url)) {
      throw new Error(
        `${at}: field "affiliate_url" must not be a live URL when affiliate_enrollment is "rejected" — a refused program pays no commission (got "${row.affiliate_url}")`,
      );
    }
    if (row.affiliate_enrollment === 'approved' && !isLiveAffiliateUrl(row.affiliate_url)) {
      throw new Error(
        `${at}: field "affiliate_url" must be an absolute http(s) URL when affiliate_enrollment is "approved" (got "${row.affiliate_url}")`,
      );
    }
    if (!isLiveAffiliateUrl(row.affiliate_url) && row.affiliate_url !== placeholderAffiliateUrl(row.id)) {
      throw new Error(
        `${at}: field "affiliate_url" must be an absolute http(s) URL or exactly "${placeholderAffiliateUrl(row.id)}" (got "${row.affiliate_url}")`,
      );
    }
  });
  return true;
}

/**
 * Flags one row (KTD8). `hasProgram` is the row's locale affiliate-program availability (R2).
 * @param {ToolRow} row
 * @param {boolean} hasProgram
 * @returns {EvaluatedRow}
 */
export function qualifyRow(row, hasProgram) {
  const demand = row.demand_monthly;
  // A page is only worth indexing if it is a comparison. The schema makes
  // `content` optional — "a row qualifies on demand alone and is authored
  // separately" — so an unauthored row above INDEX_MIN was emitting an
  // indexable, sitemap-listed page whose entire body was a title, a demand
  // sentence and an affiliate disclosure: no shortlist, no FAQ, no sources.
  // That is the thinnest possible artifact for a page advertised as a
  // comparison, and it contradicts R5, which makes authored content the
  // deliverable of each page rather than a follow-up. Authored pages are also
  // the only ones the R5 gate checks, so the thin page slipped past it.
  const hasContent = typeof row.content === 'object' && row.content !== null;
  return {
    ...row,
    has_program: hasProgram,
    has_content: hasContent,
    qualified: demand >= PAGE_MIN && hasProgram,
    indexable: demand >= INDEX_MIN && hasProgram && hasContent,
    excluded_reason:
      demand < PAGE_MIN
        ? `demand_monthly ${demand} below PAGE_MIN ${PAGE_MIN}`
        : !hasProgram
          ? `locale "${row.locale}" has no affiliate program (R2 deferral)`
          : !hasContent
            ? 'no authored content yet (R5): the page earns its place at PAGE_MIN but is not indexable until it is a comparison'
            : null,
  };
}

/**
 * Does the built site carry at least one real affiliate link?
 *
 * Three surfaces make a claim about this and each computed it separately:
 * the root index filtered the *indexable* rows, the locale hubs and the page
 * disclosure filtered the *qualified* rows, and the build assertions filtered
 * the qualified rows a third time inline. Those sets differ whenever an
 * enrolled row is qualified but not indexable — a page with demand between
 * PAGE_MIN and INDEX_MIN, which is exactly what the committed table cannot
 * express because every row is `pending`.
 *
 * Probed that state (the only approved row being a demand-60 `noindex` page):
 *
 *   raycast qualified: true | indexable: false
 *   root index claims affiliate links : false
 *   /en/ /es/ /de/ hub discloses       : true
 *   noindex page carries sponsored link: true
 *
 * So `/` told a visitor the site has no affiliate links while every page it
 * links to said otherwise — the site's one commercial fact, contradicted by
 * the front door. R8 is a statement about the site, and the page carrying the
 * link is a real page whether or not it earned indexing, so the honest basis
 * is the *qualified* set: rows that actually produced a route. `indexable` was
 * never the right question, it is KTD8's crawl-budget question.
 *
 * Exported from the gate so the templates and the assertions cannot drift
 * apart again — the same reason `isLiveAffiliateUrl` is shared.
 *
 * @param {EvaluatedRow[]} evaluated rows as returned by `evaluateTable`
 * @returns {boolean}
 */
export function siteCarriesAffiliateLink(evaluated) {
  return evaluated.some(
    (row) => row.qualified && row.affiliate_enrollment === 'approved' && isLiveAffiliateUrl(row.affiliate_url),
  );
}

/**
 * Every row flagged, in table order.
 * @param {ToolRow[]} rows
 * @returns {EvaluatedRow[]}
 */
export function evaluateTable(rows) {
  assertValidRows(rows);
  const programLocales = localesWithProgram(rows);
  return rows.map((row) => qualifyRow(row, programLocales.has(row.locale)));
}

/**
 * Qualified rows ranked by demand descending, ties broken by id (KTD3: deterministic order).
 * @param {EvaluatedRow[]} evaluated
 * @returns {EvaluatedRow[]}
 */
export function rankQualified(evaluated) {
  return evaluated
    .filter((row) => row.qualified)
    .sort((a, b) => b.demand_monthly - a.demand_monthly || a.id.localeCompare(b.id));
}

/**
 * The sample batch: top `size` qualified rows (U2 step 4).
 * @param {ToolRow[]} rows
 * @param {number} size
 * @returns {EvaluatedRow[]}
 */
export function selectSampleBatch(rows, size = 5) {
  const ranked = rankQualified(evaluateTable(rows));
  return ranked.slice(0, size);
}

async function main() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const tablePath = path.resolve(here, '..', 'data', 'tools.json');
  const rows = JSON.parse(await readFile(tablePath, 'utf8'));
  const evaluated = evaluateTable(rows);
  const ranked = rankQualified(evaluated);

  console.log(`rows: ${rows.length}`);
  console.log(`qualified: ${ranked.length}`);
  console.log(`indexable: ${ranked.filter((r) => r.indexable).length}`);
  console.log(`locales with program: ${[...localesWithProgram(rows)].join(', ') || 'none'}`);
  console.log(`\nranking (demand desc):`);
  for (const row of ranked) {
    console.log(
      `  ${String(row.demand_monthly).padStart(6)}  ${row.indexable ? 'indexable' : 'noindex '}  ${row.locale}/${row.slug}`,
    );
  }
  const excluded = evaluated.filter((row) => !row.qualified);
  if (excluded.length > 0) {
    console.log(`\nexcluded (${excluded.length}):`);
    for (const row of excluded) {
      console.log(`  ${row.locale}/${row.slug} — ${row.excluded_reason}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`validation failed: ${error.message}`);
    process.exit(1);
  });
}