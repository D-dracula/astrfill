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
 * @typedef {object} UiStrings
 * @property {string} home Breadcrumb and nav label for the root index.
 * @property {string} demandHeading Section heading above the demand evidence.
 * @property {string} demandSentence `{n}` is the monthly search volume, `{source}`
 *   is the row's own recorded `demand_source`.
 * @property {string} cta Affiliate CTA button label.
 * @property {string} enrollmentPending Disclosure shown while affiliate enrollment is pending.
 * @property {string} enrollmentRejected Disclosure shown when the program *refused* the site's application.
 *   Deliberately not folded into `enrollmentPending`: that string promises the link will activate once the
 *   account is approved, which is the opposite of what a rejection means, and both render on the same page shape.
 * @property {string} affiliateDisclosure Statement that the site earns a commission on some outbound
 *   links. R8 monetizes through affiliate links only, and it must say so on the page carrying the
 *   link (see the R8 assertion in scripts/build-assertions.test.mjs).
 * @property {string} siteAffiliateNotice The root index's site-wide affiliate sentence.
 *   English only by design — `/` is the x-default language picker and declares
 *   lang="en" — but it lives here so the string has one source instead of a copy
 *   in the template plus a literal grep in each test that checks it.
 * @property {string} evidenceNote Where the page's prices and features come from. Rendered on
 *   product pages only, immediately after `affiliateDisclosure`, and it is a claim about this
 *   page's geometry — which is why it is not part of `affiliateDisclosure`. See the note there.
 * @property {string} shortlistHeading Section heading for the picks list.
 * @property {string} pricingLabel
 * @property {string} bestForLabel
 * @property {string} officialSite `{name}` is the pick's product name.
 * @property {string} questionsHeading
 * @property {string} sourcesHeading
 * @property {string} hubTitle Hub page heading, e.g. "Deutsch Tool-Alternativen".
 * @property {string} hubDescription Hub page meta description: `{lead}`, `{language}`, `{suffix}`.
 * @property {{ one: string, many: string }} hubCountLead Determiner *and* count for `hubDescription`
 *   ("All {count}", "Las {count}", "Alle {count}"). It is one unit rather than a bare word plus a
 *   separate `{count}` because all three languages make the numeral itself agree: English and
 *   Spanish drop the digit entirely in the singular ("The one English tool comparison", "La única
 *   comparativa"), and German drops the determiner instead ("1 Tool-Vergleich"). Passing `{count}`
 *   separately made "Nur ein 1 Tool-Vergleich" unavoidable.
 * @property {string} hubCountLine Hub page body line: `{count}` comparisons in this language.
 * @property {{ one: string, many: string }} hubCountSuffix Plural suffix for `hubCountLine`.
 *   German needs "Vergleich"/"Vergleiche", which no single `s` suffix can express.
 * @property {string} hubElsewhereHeading Hub page nav heading to the other locale hubs.
 * @property {string} allLanguages Hub page link back to the root index.
 * @property {string} allLocaleComparisons Hub link to a locale: "All {language} comparisons".
 * @property {string} relatedHeading Product page nav heading.
 * @property {string} breadcrumbLabel `aria-label` of the breadcrumb nav. Screen
 *   readers announce it verbatim, so it is chrome and must follow the page locale.
 * @property {string} relatedPagesLabel `aria-label` of the related-pages nav.
 */

/** @type {UiStrings} */
const EN = {
  home: 'Home',
  demandHeading: 'Verified demand',
  demandSentence: '{n} searches per month for this query. Source: {source}.',
  cta: 'See the top pick',
  // The `<code>` element around rel= was dropped and its text folded in here: an
  // attribute value in this table contains double quotes, which Astro escapes to
  // `&quot;` in the output, so a test comparing the raw string against rendered
  // HTML can never match it. One source of truth beats markup that cannot be
  // asserted.
  siteAffiliateNotice:
    'Some outbound links are affiliate links. They are marked rel=sponsored nofollow and never change what we recommend.',
  affiliateDisclosure:
    'Some outbound links on this page are affiliate links. If you click one and buy through it, astrfill may earn a commission at no extra cost to you. It never changes which tool we rank first.',
  evidenceNote:
    'The prices and features in the shortlist below are read from the sources cited at the bottom of this page.',
  enrollmentPending:
    'Enrollment pending — this referral link activates once the affiliate account is approved.',
  enrollmentRejected:
    'The program declined this site’s application, so this page carries no referral link and earns nothing from it.',
  shortlistHeading: 'The shortlist',
  pricingLabel: 'Pricing:',
  bestForLabel: 'Best for:',
  officialSite: '{name} official site',
  questionsHeading: 'Questions',
  sourcesHeading: 'Sources',
  hubTitle: '{language} tool alternatives, compared on evidence',
  hubDescription:
    '{lead} {language} tool comparison{suffix} on astrfill. Every page here cleared a verified search-demand check, with pricing read from the vendors\u2019 own pages.',
  hubCountLead: { one: 'The one', many: 'All {count}' },
  hubCountLine:
    '{count} comparison{suffix} in this language. Every one cleared a verified search-demand check before it was published.',
  hubCountSuffix: { one: '', many: 's' },
  hubElsewhereHeading: 'Elsewhere on astrfill',
  allLanguages: 'All languages',
  allLocaleComparisons: 'All {language} comparisons',
  relatedHeading: 'Related comparisons',
  breadcrumbLabel: 'Breadcrumb',
  relatedPagesLabel: 'Related pages',
};

/** @type {UiStrings} */
const ES = {
  home: 'Inicio',
  demandHeading: 'Demanda verificada',
  demandSentence:
    '{n} búsquedas al mes para esta consulta. Fuente: {source}.',
  cta: 'Ver la mejor opción',
  affiliateDisclosure:
    'Algunos enlaces salientes de esta página son enlaces de afiliado. Si haces clic en uno y compras a través de él, astrfill puede recibir una comisión sin ningún coste adicional para ti. Nunca cambia qué herramienta colocamos en primer lugar.',
  evidenceNote:
    'Los precios y las características de la selección de abajo se leen de las fuentes citadas al final de esta página.',
  enrollmentPending: 'Registro pendiente: este enlace de afiliado se activa cuando se apruebe la cuenta de afiliado.',
  enrollmentRejected:
    'El programa rechazó la solicitud de este sitio, por lo que esta página no incluye ningún enlace de afiliado y no gana nada con ella.',
  shortlistHeading: 'La selección',
  pricingLabel: 'Precio:',
  bestForLabel: 'Ideal para:',
  officialSite: 'Sitio oficial de {name}',
  questionsHeading: 'Preguntas',
  sourcesHeading: 'Fuentes',
  hubTitle: 'Alternativas de herramientas en {language}, comparadas con datos',
  hubDescription:
    '{lead} comparativa{suffix} de herramientas en {language} de astrfill. Cada página superó una verificación de demanda de búsqueda, con los precios leídos de las páginas de los propios proveedores.',
  hubCountLead: { one: 'La única', many: 'Las {count}' },
  hubCountLine:
    '{count} comparativa{suffix} en este idioma. Cada una superó una verificación de demanda de búsqueda antes de publicarse.',
  hubCountSuffix: { one: '', many: 's' },
  hubElsewhereHeading: 'Más comparativas en astrfill',
  allLanguages: 'Todos los idiomas',
  allLocaleComparisons: 'Todas las comparativas en {language}',
  relatedHeading: 'Comparativas relacionadas',
  breadcrumbLabel: 'Ruta de navegación',
  relatedPagesLabel: 'Páginas relacionadas',
};

/** @type {UiStrings} */
const DE = {
  home: 'Startseite',
  demandHeading: 'Verifizierte Nachfrage',
  demandSentence:
    '{n} Suchanfragen pro Monat für diese Abfrage. Quelle: {source}.',
  cta: 'Top-Empfehlung ansehen',
  affiliateDisclosure:
    'Einige ausgehende Links auf dieser Seite sind Affiliate-Links. Wenn Sie einen anklicken und darüber etwas kaufen, kann astrfill eine Provision erhalten — für Sie entstehen dadurch keine zusätzlichen Kosten. Das ändert nie, welches Tool wir an erster Stelle platzieren.',
  evidenceNote:
    'Die Preise und Funktionen in der Auswahl unten stammen aus den an der Seite unten aufgeführten Quellen.',
  enrollmentPending: 'Registrierung ausstehend: Dieser Affiliate-Link wird aktiv, sobald das Affiliate-Konto genehmigt ist.',
  enrollmentRejected:
    'Das Programm hat die Anmeldung dieser Website abgelehnt. Diese Seite enthält daher keinen Affiliate-Link und verdient daran nichts.',
  shortlistHeading: 'Die Auswahl',
  pricingLabel: 'Preis:',
  bestForLabel: 'Ideal für:',
  officialSite: 'Offizielle Website von {name}',
  questionsHeading: 'Fragen',
  sourcesHeading: 'Quellen',
  hubTitle: 'Tool-Alternativen auf {language}, nach Belegen verglichen',
  hubDescription:
    '{lead} Tool-Vergleich{suffix} auf {language} bei astrfill. Jede Seite hat eine geprüfte Suchnachfrage bestanden, die Preise stammen von den Preisseiten der Anbieter selbst.',
  hubCountLead: { one: '1', many: 'Alle {count}' },
  hubCountLine:
    '{count} Vergleich{suffix} in dieser Sprache. Jeder hat vor der Veröffentlichung eine geprüfte Suchanfragen-Nachfrage bestanden.',
  hubCountSuffix: { one: '', many: 'e' },
  hubElsewhereHeading: 'Weitere Vergleiche auf astrfill',
  allLanguages: 'Alle Sprachen',
  allLocaleComparisons: 'Alle {language}-Vergleiche',
  relatedHeading: 'Ähnliche Vergleiche',
  breadcrumbLabel: 'Brotkrümelnavigation',
  relatedPagesLabel: 'Verwandte Seiten',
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