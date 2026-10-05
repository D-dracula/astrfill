#!/usr/bin/env node
/**
 * Citation reachability check (R5).
 *
 * The offline gate in `scripts/validate-data.mjs` decides the *shape* of a
 * citation: https, a real hostname, no placeholder filler in the path. That is a
 * proxy. A URL can pass it and still be a 404, a login wall, or a redirect to a
 * page that no longer carries the price it is cited for — which matters here
 * because every page states in its own words that its prices were "read from the
 * vendor's own pages", and Kinsta's rejection list and Google's thin-content
 * judgement both treat unverifiable sourcing as a content problem, not a typo.
 *
 * This script is therefore NOT part of `npm test`: it needs the network, and a
 * build gate that depends on a third party is a gate that fails for reasons
 * unrelated to the code. It is run deliberately, its output recorded, and the
 * result kept in `docs/citation-check.md`.
 *
 *   node scripts/check-citations.mjs            # check every citation
 *   node scripts/check-citations.mjs --json     # machine-readable
 *   node scripts/check-citations.mjs --timeout 4000
 *
 * Exit 0 when every citation answers 2xx/3xx, 1 when one does not.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const tablePath = path.resolve(here, '..', 'data', 'tools.json');

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const timeoutFlag = args.indexOf('--timeout');
const TIMEOUT_MS = timeoutFlag > -1 ? Number(args[timeoutFlag + 1]) || 15000 : 15000;

/** Statuses that mean "a reader can open this and read the price". */
function ok(status) {
  return status >= 200 && status < 400;
}

/**
 * Hosts that answer a scripted request with a 403 bot wall while serving the
 * page to a browser. Listing a host here is a claim that *this* wall is not a
 * dead citation, and the claim is recorded in `docs/citation-check.md` with the
 * evidence — it is not a way to silence a check. microsoft.com is the only one:
 * it walls on the datacenter IP this VPS runs from, for both the en-us and es-es
 * Teams pages, while the same URLs resolve normally for a browser session.
 */
const KNOWN_BOT_WALLS = new Set(['www.microsoft.com']);

/**
 * Fetch one URL and report what happened. Follows redirects so a vendor moving a
 * pricing page is visible as the final status, and reports the landing URL so a
 * silent redirect to a marketing homepage is obvious.
 */
async function probe(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        // A plain UA: several vendor sites return 403 to a bare fetch, which
        // would be indistinguishable from a dead citation.
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
        accept: 'text/html,application/xhtml+xml',
      },
    });
    return {
      url,
      status: response.status,
      finalUrl: response.url,
      redirected: response.url !== url,
      contentType: response.headers.get('content-type') ?? '',
      error: null,
    };
  } catch (error) {
    // Network failure and DNS failure are recorded, not thrown: one unreachable
    // host must not abort the sweep.
    const reason = error?.name === 'AbortError' ? 'timeout' : String(error?.cause?.code ?? error?.message ?? error);
    return { url, status: 0, finalUrl: url, redirected: false, contentType: '', error: reason };
  } finally {
    clearTimeout(timer);
  }
}

/** Every citation in the table, with the row that owns it. */
async function citations() {
  const rows = JSON.parse(await readFile(tablePath, 'utf8'));
  const seen = new Map();
  for (const row of rows) {
    if (!row.content) continue;
    const entries = [
      ...row.content.picks.map((pick) => ({ url: pick.url, kind: 'pick', label: pick.name })),
      ...row.content.sources.map((source) => ({ url: source.url, kind: 'source', label: source.label })),
    ];
    for (const entry of entries) {
      if (!seen.has(entry.url)) seen.set(entry.url, { ...entry, rows: [row.id] });
      else seen.get(entry.url).rows.push(row.id);
    }
  }
  return [...seen.values()];
}

const list = await citations();
const results = [];
for (const citation of list) {
  results.push({ ...citation, ...(await probe(citation.url)) });
}

// A 403 from a declared bot wall is a wall, not a dead link — reported
// separately so it cannot hide a real failure in the same bucket.
const walled = results.filter(
  (r) => r.status === 403 && KNOWN_BOT_WALLS.has(new URL(r.url).hostname),
);
const failing = results.filter((r) => !ok(r.status) && !walled.includes(r));
// A redirect is not a failure — vendors move pricing pages — but it is recorded,
// because a redirect to a generic homepage means the price is no longer there.
const redirected = results.filter((r) => r.redirected && ok(r.status));

if (asJson) {
  console.log(
    JSON.stringify(
      { checkedAt: new Date().toISOString(), total: results.length, failing, walled, redirected, results },
      null,
      2,
    ),
  );
} else {
  console.log(`citations: ${results.length}`);
  for (const r of results) {
    const flag = ok(r.status) ? (r.redirected ? '→' : 'ok') : 'FAIL';
    console.log(`  ${flag.padEnd(4)} ${String(r.status).padStart(3)}  ${r.url}`);
    if (r.redirected) console.log(`        landed on ${r.finalUrl}`);
    if (r.error) console.log(`        error: ${r.error}`);
  }
  if (redirected.length) console.log(`\nredirected (not failures, but the price may have moved): ${redirected.length}`);
  if (walled.length) {
    console.log(`\nbot-walled, declared (not counted as failures): ${walled.length}`);
    for (const r of walled) console.log(`  403 ${r.url}  (${r.kind}, cited by ${r.rows.join(', ')})`);
  }
  if (failing.length) {
    console.log(`\nunreachable citations: ${failing.length}`);
    for (const r of failing) console.log(`  ${r.status || 'ERR'} ${r.url}  (${r.kind}, cited by ${r.rows.join(', ')})`);
  }
}

process.exit(failing.length > 0 ? 1 : 0);