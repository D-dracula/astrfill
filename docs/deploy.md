# Deploy runbook — astrfill

Runbook for the U4 steps that this environment cannot perform on its own:
affiliate enrollment, Cloudflare Pages connection, Google Search Console, and
the VPS migration (KTD6, KD6/R10). Everything here is executed **by a human
operator after approving the action in chat** — no step below is performed
automatically.

## 0. Local gate (must be green before any deploy)

```bash
cd /root/astrfill
npm ci
npm test          # validate-data tests, then build assertions
npm run build     # writes dist/
```

Both commands must exit 0. `npm test` runs the post-build assertions against
`dist/`, so run it *after* `npm run build`.

The assertions also cover the navigational pages, not just the generated ones:
`/`, every locale hub and every product page must carry a self-referencing
canonical built from `SITE_URL`, one hreflang per serving locale, `x-default`,
and JSON-LD. A page in the sitemap without a canonical fails the build.

## 1. Affiliate program enrollment (R2/R8)

**Status: researched and shortlisted; application not yet submitted.** The
shortlist below was compiled by reading each program's own official affiliate
page on 2026-10-03. Per-row copies live in `data/tools.json` under
`affiliate_candidates`, and `affiliate_enrollment` is `pending` for every row.

### Verified shortlist (no traffic floor found)

| Program | Commission | Approval | Why it fits |
|---|---|---|---|
| [ClickUp](https://clickup.com/affiliate) | Lifetime recurring. Note: the marketing page says "up to $25 per signup" while the PartnerStack page states $2.50/$10/$28 by country tier — **confirm after approval** | Manual, via PartnerStack | Explicitly permits blogs and comparison content |
| [Typeform](https://www.typeform.com/partners/) | 15% recurring, capped at $500 | **Self-serve — no application form** | Zero gate; the only program reachable without review |
| [Hostinger](https://www.hostinger.com/affiliates) | Official page: starts at 40% of first purchase, rising with volume | Manual, up to 5 business days | Hosting matches a comparison-site audience |

Recommended order: **Typeform** first (instant, first reachable conversion),
then **ClickUp** (best vertical fit), then **Hostinger**.

### Rejected for launch — traffic or audience floor

| Program | Stated requirement |
|---|---|
| Semrush | "your website(s) should have a minimum of 1,000 unique visitors in monthly traffic"; declines sites "under construction" |
| Bluehost | requires "a working URL, appropriate content, and some traffic directed to the site" |
| Shopify | requires "an active website… an established audience" |
| Ghost | requires "an established audience (~10,000 people or more)" |
| Kinsta | rejects sites under construction and sites "that display lists of tools or services with no further information" |

The Kinsta criterion is a content-shape constraint worth keeping in mind as
the batch scales: comparison pages need real editorial content, not bare lists.

### To complete enrollment

1. Apply to Typeform first (self-serve), then ClickUp via PartnerStack.
2. Replace the `PLACEHOLDER-*` values in `data/tools.json` with the real
   tracking URLs for the top-ranked rows.
3. Set `affiliate_program` to the enrolled program's name and
   `affiliate_enrollment` to `approved`.
4. Run `npm run build && npm test`. The pending-enrollment disclosure on each
   page disappears automatically, and the build assertions then require a real
   non-placeholder URL: an `approved` row carrying a `PLACEHOLDER-<id>` token
   fails validation, so the status flag and the URL cannot disagree.

Until then the page does **not** render the CTA as a link at all. A pending row's
`affiliate_url` is the token `PLACEHOLDER-<id>`, which is not a URL; rendering it
as an `href` produced a `rel="sponsored nofollow"` anchor resolving to a 404 on
our own domain, and a matching `Offer.url` in the JSON-LD. The CTA is now a
non-interactive element marked `data-cta-state="enrollment-pending"` carrying the
localized enrollment note, and no `Offer` is claimed. Substituting real URLs in
step 2 turns it back into a sponsored anchor with no template edit.

Because R9 is measured on the first affiliate click, a CTA pointing nowhere is
worse than no CTA: it cannot produce the conversion and it spends the reader's
trust on the site's only commercial element.

Unverified: Kit (ConvertKit) — `kit.com` is behind anti-bot walls on every fetch
method, so third-party claims are not cited. No official affiliate page was
found for Zapier, monday.com, Tally, Pocus, or Namecheap, so no numbers are
claimed for them.

## 2. Cloudflare Pages (KTD6)

Free static hosting, git-integrated push-to-deploy.

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Output directory | `dist` |
| Node version env | `NODE_VERSION=22` |
| **`SITE_URL` env** | **`https://<your-domain>`** — the only value you must set |
| Framework preset | Astro |
| Git repo | `git@github.com:D-dracula/astrfill.git`, branch `main` |

Conflict note (KTD6): Cloudflare now recommends Workers static assets for new
projects. Pages is kept for its simpler git-integrated workflow. `dist/` is
host-portable, so a later switch is configuration-only.

Before the first deploy, set `SITE_URL` in the Pages environment variables (or
in `.env` locally). Do not edit the origin in any source file: it is defined
once in `astro.config.mjs`, which reads the env var, and the post-build
assertions read the origin back out of `dist/robots.txt`, so a missed
placeholder cannot ship. Locally, preview the real origin with:

```bash
SITE_URL=https://your-domain npm run build && npm run test:build
```

The scoped form above is correct and is what the assertions expect: the build
resolves the origin, and the assertions then read it back out of `dist/`. They
do **not** re-read `SITE_URL` from their own environment, so a stale `dist/`
cannot silently pass — if `SITE_URL` is also exported when you run the
assertions, they additionally fail unless `dist/` was built for exactly that
origin. Always rebuild immediately before asserting.

## 3. Google Search Console (R9)

1. Add a **Domain** property for the live domain.
2. Verify by DNS TXT (preferred) or drop the verification file in `public/`
   before the next build.
3. After the first successful deploy, submit `https://<domain>/sitemap-index.xml`.
4. Confirm the sitemap lists only indexable URLs — the `noindex` pages are
   filtered out of it by `astro.config.mjs`.

R9's success signal is the first affiliate click in the network's reporting,
cross-checked against Search Console impressions.

## 4. VPS (KD6/R10) — verified 2026-10-03

The development host is already a VPS, so the migration gate was executed as a
clean-clone check rather than a move.

| Field | Value |
|---|---|
| Host | `vmi3566009`, Ubuntu 24.04.5 LTS |
| Public IP | `5.189.166.148` |
| Access | `root@` over SSH, key `~/.ssh/id_ed25519` |
| Working copy | `/root/astrfill` |
| Node | v26.7.0 runtime; `.nvmrc` pins `22` for builds (KTD1) |

Verification performed (fresh clone to `/root/vps-clone-check` from the GitHub
remote, so nothing from the working copy was reused):

```
git clone git@github.com:D-dracula/astrfill.git /root/vps-clone-check
cd /root/vps-clone-check && npm ci && npm run build && npm test
INSTALL=0   # npm ci
BUILD=0     # astro build
tests 13 / pass 13 / fail 0   # validate-data
tests 13 / pass 13 / fail 0   # build assertions
```

Record here when known:

- Domain pointing at the host:
- Branch protection on `main`:
- Who may trigger a deploy:

## 5. Per-batch loop after launch (F1)

1. Add candidate rows to `data/tools.json` with `demand_monthly` + `demand_source`.
2. `npm run validate:data` — review which rows qualify and which locales defer.
3. Author content for the qualified rows (Hermes, per R5).
4. `npm test && npm run build`, then commit and push; Cloudflare deploys.
5. Watch Search Console and the affiliate report for the first click (R9/AE3).

## 6. R7 scaling gate

`npm test` includes `scripts/scaling-spot-check.test.mjs`, which satisfies the
Verification Contract row "adding a qualified row to `data/tools.json` produces a
new URL without template edits". It copies the project into a temp directory,
builds once as a baseline, appends a synthetic qualified row to the copied table,
asserts that no template file changed, then rebuilds and asserts the new URL
exists, is indexable, and leaves the pre-existing URLs intact. The working copy
and its `dist/` are never touched. `npm run test:scaling` runs it alone; it takes
roughly 30 seconds because it runs two real builds.

## 7. Build heap (R7)

`npm run build` runs with `NODE_OPTIONS=--max-old-space-size=4096`. Measured on
this VPS (2026-10-04): a ~5,000-page build dies with
`FATAL ERROR: Ineffective mark-compacts near heap limit` on the default ~2 GB
heap, and completes in ~6 minutes at 4 GB — with the noindex set memoized, which
`astro.config.mjs` does. Together they keep a 5,000-page build inside
Cloudflare's 20-minute build timeout.

The flag lives in the `build` script rather than in `.env` or the dashboard so
the local gate, the VPS build and the Cloudflare build all get the same heap.
A host with less than 4 GB free will not be helped by it; the current 11-page
sample batch needs neither the heap nor the memoization, and both only start
paying around ~500 pages.

## 8. Page weight budget (R7)

`scripts/build-assertions.test.mjs` fails the build if any generated HTML file
exceeds **30 KB**. The largest page in the current sample batch is ~11 KB, so
the budget is a ceiling against a silent size regression rather than a target.
It is checked against `dist/` after every build and costs nothing.