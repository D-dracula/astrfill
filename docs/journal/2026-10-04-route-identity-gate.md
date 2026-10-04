# Run journal

## 2026-10-04 — the validation gate now owns route identity, not just row identity

**Goal:** Seventh audit pass, run against the R7 scaling path rather than the committed
table. The previous run's carried-forward note said the remaining autonomous work is batch
volume — adding qualified rows to `data/tools.json`. So this run added rows to a copy of
the table and watched what the build did with them.

**Defect:** two rows with distinct ids that render the same `/{locale}/{slug}/` URL.
Probed by appending a row duplicating `en-raycast-alternative` at demand 70:

```
20:03:45 [WARN] [build] Could not render `/en/raycast-alternative` from route `/[locale]/[...slug]`
                as it conflicts with higher priority route `/[locale]/[...slug]`.
20:03:45 [build] 11 page(s) built in 3.16s
20:03:45 [build] Complete!
```

A WARN, exit 0. One qualified row's page was silently destroyed and the batch published
seven pages where the gate had approved eight. R4 says a qualified row earns a page; R1
approved that row on real demand, so this is the gate under-delivering on its own decision.

**Why nothing caught it:** three layers all miss it.
- `assertValidRows` checked duplicate `id`, and the ids *were* distinct — the probe
  collided on `locale × slug`, which is the actual route identity under KTD4.
- Astro resolves the collision by dropping a route with a warning, not an error, so
  `npm run build` exited 0.
- The AE1 assertion, "build emits a URL for every qualified row", resolves each row to a
  *file*. Both rows resolve to the same surviving file, so it passes — it counts files,
  not rows, and page loss is invisible to it by construction.

**Change:**
- `scripts/validate-data.mjs`: `assertValidRows` now tracks `/{locale}/{slug}/` in a
  `seenRoutes` map and throws naming the route and the row that already produces it. It
  also asserts `slug === tool_slug + need_slug`: the route is generated from the
  `[tool × need]` template, while hreflang clusters and sibling links are matched on
  `tool_slug`, so a drifted `slug` builds a page whose URL no longer implies its own tool
  and need, outside the cluster its key names. Probed: `slug: 'raycast-alternatives'`
  built a clean page with no complaint from any gate.
- `scripts/validate-data.test.mjs`: two tests, including the negative case that the same
  slug in a *different* locale still passes (the route is locale-prefixed, KTD4).

**A fixture defect the gate exposed, kept as a fixture fix rather than a gate exception:**
`selectSampleBatch caps the sample batch` built its three fixtures by varying only `id` and
`demand_monthly`, so all three rendered `/en/tool-alternative/`. It was testing ranking on
a table that could never have produced three pages. Each fixture is now a distinct
`[tool × need]` pair with a matching `slug`. The test's intent is unchanged; the table it
was ranking became a shape that can exist.

**Verification — RED before implementation.** On the pre-fix tree, the duplicate-route
probe built with a WARN and exit 0 and `node --test scripts/build-assertions.test.mjs`
reported 33/33 pass. Post-fix, both probes fail the build at config load:

```
### duplicate route probe:
[astro] Unable to load your Astro config
row 8: duplicate route "/en/raycast-alternative/" — it is already produced by row 2. Two rows
with different ids still collapse into one page, so one qualified row would never be published.

### drifted slug probe:
row 2: field "slug" must be "raycast-alternative" (tool_slug + need_slug) for the
[tool × need] route (got "raycast-alternatives")
```

**Evidence:**
```
$ npm run build
20:08:30 [build] 11 page(s) built in 3.30s
20:08:30 [build] Complete!

$ npm test
ℹ tests 21 / ℹ pass 21 / ℹ fail 0    # validate-data (was 19)
ℹ tests 33 / ℹ pass 33 / ℹ fail 0    # build assertions
ℹ tests  3 / ℹ pass  3 / ℹ fail 0    # build-in-isolation gates

$ npm run check
- 0 errors / - 0 warnings / - 0 hints   (15 files)
```

**Next:** unchanged human gates — affiliate enrollment (Typeform, then ClickUp via
PartnerStack; the `de` locale now has Awin's German publisher programme as evidenced
open signup), a real `SITE_URL`, Cloudflare Pages, GSC verification; runbook in
`docs/deploy.md`. Under R4 the remaining autonomous work is batch volume toward 30–50
pages, gated on real `demand_monthly` values from Google Keyword Planner's free tier
(KTD7), which needs a Google Ads account from the operator.

Pattern worth carrying forward, now three for three: every defect found by this audit
lived in a *state* rather than in the path the committed table exercises — approved
enrollment, a hub-less locale, and now a colliding route. The committed table is 7 rows
and cannot express most of the configurations the pipeline has to survive. Probing a
*copy* of the data with one field changed reaches them; reading the table does not.