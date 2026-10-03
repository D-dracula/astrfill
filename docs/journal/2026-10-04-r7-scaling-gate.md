# Run journal

## 2026-10-04 — R7 scaling gate made real

**Goal:** Close the one Verification Contract row that was labelled as covered
but not actually implemented: "Scaling spot-check — adding a qualified row to
`data/tools.json` produces a new URL without template edits (R7)".

**Finding:** `scripts/build-assertions.test.mjs` carried the test name
`scaling spot-check: every locale hub route is emitted (R7)`, but its body only
re-asserted that each serving locale has a hub route. It would still pass if
page generation became hardcoded to the current set of rows, so it did not
prove R7 (scale to thousands of pages without architectural rework).

**Change:** Added `scripts/scaling-spot-check.test.mjs`. It copies the project
into a temp directory (symlinking `node_modules`), builds a baseline in which a
synthetic qualified row is absent, appends that row to the copied
`data/tools.json`, hashes `src/pages`, `src/components`, `src/layouts` and
`astro.config.mjs` to prove no template changed, then rebuilds and asserts the
new URL exists, is indexable, renders the row title, and leaves the existing
URLs intact. Wired into `npm test` as a third suite plus `npm run test:scaling`.
The working copy and its `dist/` are never mutated.

**Evidence:**
```
$ npm run build
00:04:45 [build] 9 page(s) built in 6.35s
00:04:45 [build] Complete!

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0    # validate-data
ℹ tests 14 / ℹ pass 14 / ℹ fail 0    # build assertions
✔ adding a qualified row yields a new URL with no template edits (R7 scaling gate) (26699ms)
ℹ tests 1 / ℹ pass 1 / ℹ fail 0      # scaling gate

$ git log --oneline -1
7a72b13 test(u4): make the R7 scaling gate real instead of a relabelled hub check
PUSHED (origin/main)
```

**Next:** The remaining Definition-of-Done rows are all human-operator gated and
cannot be advanced autonomously: affiliate enrollment (a Typeform self-serve
application needs account and payout details), the Cloudflare Pages connection,
GSC property verification, and setting the real `SITE_URL` in
`astro.config.mjs` and `scripts/build-assertions.test.mjs` before the first
deploy. `docs/deploy.md` carries the runbook for each. Next autonomous work is
batch two: research and add validated rows for the deferred `de` locale once a
program accepting German publishers is verified, per R2/R3.