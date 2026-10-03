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

## 1. Affiliate program enrollment (R2/R8)

The table in `data/tools.json` currently carries placeholder `affiliate_url`
values (`PLACEHOLDER-*`) and `affiliate_program: "Program name recorded at U4
enrollment"`. Zero enrollments are confirmed as of 2026-10-03 — per the plan's
Goal Capsule this is a **launch-blocking open question**, not a silent deferral.

To clear it:

1. Choose the sample language's network (English or Spanish; both pass the
   R1/R2 gate today — see `npm run validate:data`).
2. Apply to a program that accepts new, low-traffic sites.
3. Replace the `PLACEHOLDER-*` values in `data/tools.json` with the real
   tracking URLs for the top-ranked rows, and set `affiliate_program` to the
   program name.
4. Re-run `npm run build && npm test`. Each page's CTA must still carry
   `rel="sponsored nofollow"` — the build assertions enforce this.

Until step 3 is done, clicking the CTA on a live page goes nowhere. Do not
publish with placeholders in place.

## 2. Cloudflare Pages (KTD6)

Free static hosting, git-integrated push-to-deploy.

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Output directory | `dist` |
| Node version env | `NODE_VERSION=22` |
| Framework preset | Astro |
| Git repo | `git@github.com:D-dracula/astrfill.git`, branch `main` |

Conflict note (KTD6): Cloudflare now recommends Workers static assets for new
projects. Pages is kept for its simpler git-integrated workflow. `dist/` is
host-portable, so a later switch is configuration-only.

Before the first deploy, set the real domain in `astro.config.mjs`
(`SITE_URL`) and in `scripts/build-assertions.test.mjs`, then rebuild — the
sitemap, `robots.txt` and canonical tags all derive from it.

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