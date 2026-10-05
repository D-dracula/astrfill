# Citation reachability — the check and its results

Every page states in its own words that its prices were read from the vendor's own
pages. That is a claim a reader can check by opening the citation, and the offline
gate in `scripts/validate-data.mjs` only decides a citation's *shape* (https, a real
hostname, no placeholder filler in the path). Shape is a proxy for reachability.

`scripts/check-citations.mjs` is the real thing: it fetches every pick and source URL
in `data/tools.json`, follows redirects, and reports the final status and landing URL.

## Why it is not part of `npm test`

A build gate that depends on a third party's uptime is a gate that fails for reasons
unrelated to the code, and the habit of re-running it until it passes is worse than no
gate. So this is a deliberately run check whose output is recorded here, and its
result is committed. Run it when the table's citations change:

```bash
node scripts/check-citations.mjs          # human-readable
node scripts/check-citations.mjs --json   # machine-readable, for the record below
```

## Result — 2026-10-05, 30 citations

All 30 answer 2xx. One answers 403 and is declared a bot wall rather than a dead
link (below). Nine citations were **changed by this check** — the offline gate could
not see any of it:

| Was | Now | Why |
|---|---|---|
| `coda.io/pricing` (pick + source) | `superhuman.com/plans/docs` | Coda's pricing page redirects to Superhuman's, which now sells the plan. A reader following our citation landed on a different company's pricing page while the page named Coda. |
| `microsoft.com/microsoft-teams/` | `microsoft.com/en-us/microsoft-teams/group-chat-software/` | The un-prefixed URL geo-redirects; from this host it landed on `/de-de/`, so an English-language page cited a German page. |
| `fathom.video/` and `fathom.video/pricing` (×2 each) | `fathom.ai/` and `fathom.ai/pricing` | Rebrand; the old host redirects. |
| `obdev.at/launchbar/` | `obdev.at/products/launchbar/index.html` | Vendor moved the page. |
| `trae.ai/pricing` | `trae.ai/pricing` | Canonical host. |
| `anytype.io/pricing` | `anytype.io/pricing/` | Trailing-slash canonical. |
| `craft.do/pricing` | `www.craft.do/pricing` | Canonical host. |

The German page's intro was also corrected: it named Coda as a live alternative, and
now reads "Superhuman (früher Coda)". The figures did not change — the Superhuman
plans page publishes the same €12 / €15 / €33 / €40 per Doc Maker that the page
quotes — but the vendor name a reader would find at the citation did.

## The declared bot wall

`www.microsoft.com/es-es/microsoft-teams/` returns 403 to a scripted request from this
host and serves the same wall to a browser session on this IP (243 bytes of body, title
just "Microsoft"), while resolving normally for a real reader elsewhere. It is listed
in `KNOWN_BOT_WALLS` in the script rather than silently skipped, and it is reported
in its own section so it cannot be confused with a pass.

## What this check cannot do

It cannot tell whether the page it lands on still contains the price the page quotes.
That needs a human reading the citation against the sentence, which is why the prices
were read off the vendors' own pages in the first place and why each source carries a
`retrieved` date. Re-run this script when the table changes, and re-read the pricing
when a landing URL changes — which is exactly what happened to Coda.
