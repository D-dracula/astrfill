/**
 * Per-locale UI chrome (KD5, R2, R3).
 *
 * The editorial content of a page — title, description, intro, picks, FAQ — is
 * authored per row in `data/tools.json`. Everything *around* that content used
 * to be hardcoded English inside `[locale]/[...slug].astro`, which meant a page
 * carrying `lang="de"` shipped headings like "Verified demand" and "The
 * shortlist" in English. That is the multilingual targeting the site exists for
 * (KD5) failing on the pages R2 qualified.
 *
 * Strings live here rather than in the template so the locale table has one
 * auditable surface, and so `resolve()` can fall back to English loudly instead
 * of silently serving half-translated pages: `missingLocales()` is asserted by
 * `scripts/build-assertions.test.mjs`, so admitting a locale without its chrome
 * fails the gate rather than shipping English on a localized URL.
 */

/**
 * Per-locale UI chrome (KD5, R2, R3).
 *
 * The editorial content of a page — title, description, intro, picks, FAQ — is
 * authored per row in `data/tools.json`. Everything *around* that content used
 * to be hardcoded English inside `[locale]/[...slug].astro`, which meant a page
 * carrying `lang="de"` shipped headings like "Verified demand" and "The
 * shortlist" in English. That is the multilingual targeting the site exists for
 * (KD5) failing on the very pages R2 qualified.
 *
 * Typed with JSDoc rather than a `.ts` file so `scripts/build-assertions.test.mjs`
 * can import the same table the templates render from — the assertions assert
 * against `resolve(locale)`, so a copy change cannot silently desynchronize the
 * page and the gate. Same convention as `scripts/validate-data.mjs`.
 *
 * Strings live here rather than in the template so the locale table has one
 * auditable surface, and so `resolve()` can fall back to English loudly instead
 * of silently serving half-translated pages: `missingLocales()` is asserted by
 * `scripts/build-assertions.test.mjs`, so admitting a locale without its chrome
 * fails the gate rather than shipping English on a localized URL.
 *
 * @typedef {object} UiStrings
 * @property {string} home Breadcrumb and nav label for the root index.
 * @property {string} demandHeading Section heading above the demand evidence.
 * @property {string} demandSentence `{n}` is the monthly search volume.
 * @property {string} cta Affiliate CTA button label.
 * @property {string} enrollmentPending Disclosure shown while affiliate enrollment is pending.
 * @property {string} shortlistHeading Section heading for the picks list.
 * @property {string} pricingLabel
 * @property {string} bestForLabel
 * @property {string} officialSite `{name}` is the pick's product name.
 * @property {string} questionsHeading
 * @property {string} sourcesHeading
 * @property {string} hubTitle Hub page heading, e.g. "Deutsch Tool-Alternativen".
 * @property {string} hubDescription Hub page meta description: `{count}`, `{language}`, `{suffix}`.
 * @property {string} hubCountLine Hub page body line: `{count}` comparisons in this language.
 * @property {{ one: string, many: string }} hubCountSuffix Plural suffix for `hubCountLine`.
 *   German needs "Vergleich"/"Vergleiche", which no single `s` suffix can express.
 * @property {string} hubElsewhereHeading Hub page nav heading to the other locale hubs.
 * @property {string} allLanguages Hub page link back to the root index.
 * @property {string} allLocaleComparisons Hub link to a locale: "All {language} comparisons".
 * @property {string} relatedHeading Product page nav heading.
 */

/** @type {UiStrings} */
/** @type {UiStrings} */
const EN = {
  home: 'Home',
  demandHeading: 'Verified demand',
  demandSentence: '{n} searches per month for this query. Source: Google Keyword Planner (free tier).',
  cta: 'See the top pick',
  enrollmentPending:
    'Enrollment pending — this referral link activates once the affiliate account is approved. Prices and features above are cited from the sources listed below.',
  shortlistHeading: 'The shortlist',
  pricingLabel: 'Pricing:',
  bestForLabel: 'Best for:',
  officialSite: '{name} official site',
  questionsHeading: 'Questions',
  sourcesHeading: 'Sources',
  hubTitle: '{language} tool alternatives, compared on evidence',
  hubDescription:
    'All {count} {language} tool comparison{suffix} on astrfill. Every page here cleared a verified search-demand check, with pricing read from the vendors\u2019 own pages.',
  hubCountLine:
    '{count} comparison{suffix} in this language. Every one cleared a verified search-demand check before it was published.',
  hubCountSuffix: { one: '', many: 's' },
  hubElsewhereHeading: 'Elsewhere on astrfill',
  allLanguages: 'All languages',
  allLocaleComparisons: 'All {language} comparisons',
  relatedHeading: 'Related comparisons',
};

/** @type {UiStrings} */
const ES = {
  home: 'Inicio',
  demandHeading: 'Demanda verificada',
  demandSentence:
    '{n} búsquedas al mes para esta consulta. Fuente: Google Keyword Planner (nivel gratuito).',
  cta: 'Ver la mejor opción',
  enrollmentPending:
    'Registro pendiente: este enlace de afiliado se activa cuando se apruebe la cuenta de afiliado. Los precios y las características anteriores están citados de las fuentes indicadas abajo.',
  shortlistHeading: 'La selección',
  pricingLabel: 'Precio:',
  bestForLabel: 'Ideal para:',
  officialSite: 'Sitio oficial de {name}',
  questionsHeading: 'Preguntas',
  sourcesHeading: 'Fuentes',
  hubTitle: 'Alternativas de herramientas en {language}, comparadas con datos',
  hubDescription:
    'Las {count} comparativas de herramientas en {language} de astrfill. Cada página superó una verificación de demanda de búsqueda, con los precios leídos de las páginas de los propios proveedores.',
  hubCountLine:
    '{count} comparativa{suffix} en este idioma. Cada una superó una verificación de demanda de búsqueda antes de publicarse.',
  hubCountSuffix: { one: '', many: 's' },
  hubElsewhereHeading: 'Más comparativas en astrfill',
  allLanguages: 'Todos los idiomas',
  allLocaleComparisons: 'Todas las comparativas en {language}',
  relatedHeading: 'Comparativas relacionadas',
};

/** @type {UiStrings} */
const DE = {
  home: 'Startseite',
  demandHeading: 'Verifizierte Nachfrage',
  demandSentence:
    '{n} Suchanfragen pro Monat für diese Abfrage. Quelle: Google Keyword Planner (kostenlose Stufe).',
  cta: 'Top-Empfehlung ansehen',
  enrollmentPending:
    'Registrierung ausstehend: Dieser Affiliate-Link wird aktiv, sobald das Affiliate-Konto genehmigt ist. Preise und Funktionen oben stammen aus den unten genannten Quellen.',
  shortlistHeading: 'Die Auswahl',
  pricingLabel: 'Preis:',
  bestForLabel: 'Ideal für:',
  officialSite: 'Offizielle Website von {name}',
  questionsHeading: 'Fragen',
  sourcesHeading: 'Quellen',
  hubTitle: '{language} Tool-Alternativen, nach Belegen verglichen',
  hubDescription:
    'Alle {count} {language} Tool-Vergleiche auf astrfill. Jede Seite hat eine geprüfte Suchanfrage-Nachfrage bestanden, die Preise stammen von den Preisseiten der Anbieter selbst.',
  hubCountLine:
    '{count} Vergleich{suffix} in dieser Sprache. Jeder hat vor der Veröffentlichung eine geprüfte Suchanfragen-Nachfrage bestanden.',
  hubCountSuffix: { one: '', many: 'e' },
  hubElsewhereHeading: 'Weitere Vergleiche auf astrfill',
  allLanguages: 'Alle Sprachen',
  allLocaleComparisons: 'Alle {language}-Vergleiche',
  relatedHeading: 'Ähnliche Vergleiche',
};

/** @type {Record<string, UiStrings>} */
const STRINGS = { en: EN, es: ES, de: DE };

/**
 * The English table, exported so the build assertions can diff a non-English
 * locale against it. Deriving the forbidden phrases from here rather than
 * hardcoding a list means a string added to the English copy is automatically
 * covered by the check instead of silently going unasserted.
 */
export const ENGLISH_UI = EN;

/**
 * UI chrome for a locale, falling back to English when a locale has no table
 * yet. The fallback keeps a build running; the build assertions are what make
 * the gap impossible to ship.
 *
 * @param {string} locale
 * @returns {UiStrings}
 */
export function resolve(locale) {
  return STRINGS[locale] ?? EN;
}

/** Locales that qualify for a page but have no UI chrome of their own.
 *
 * @param {Iterable<string>} locales
 * @returns {string[]}
 */
export function missingLocales(locales) {
  return [...locales].filter((locale) => !STRINGS[locale]).sort();
}

/** Locales with a UI chrome table.
 *
 * @returns {string[]}
 */
export function supportedLocales() {
  return Object.keys(STRINGS).sort();
}

/**
 * Endonym for a locale, in that locale: "English", "español", "Deutsch". Used
 * for the locale hub's title and its cross-locale links, so each hub reads in
 * its own language instead of a bare uppercase code.
 *
 * @param {string} locale
 * @returns {string}
 */
export function languageName(locale) {
  return new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale.toUpperCase();
}

/** Locale-aware thousands formatting, so a German page reads `2.100`.
 *
 * @param {number} value
 * @param {string} locale
 * @returns {string}
 */
export function formatNumber(value, locale) {
  return new Intl.NumberFormat(locale).format(value);
}

/** Fills `{placeholders}` from a map, leaving unknown placeholders untouched.
 *
 * @param {string} template
 * @param {Record<string, string | number>} values
 * @returns {string}
 */
export function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    key in values ? String(values[key]) : match,
  );
}