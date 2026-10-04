# Run journal

## 2026-10-04 — site origin single-sourced and placeholder leaks gated

**Goal:** Close the last autonomous defect found while auditing the Definition
of Done: the site origin was a hardcoded placeholder duplicated in four files,
and `docs/deploy.md` told the operator to edit two of them before the first
deploy — a footgun that would have shipped a live domain with placeholder
canonicals, hreflang and a sitemap pointing at `example.com`.

**Finding:** `https://example.com` appeared in `astro.config.mjs` (the real
config), `scripts/build-assertions.test.mjs` (the assertions that check the
sitemap against it), `src/components/Seo.astro` and `src/pages/robots.txt.ts`
(both as silent `?? new URL(...)` fallbacks). The deploy runbook only mentioned
two of the four. Worse, the two fallbacks were unreachable-but-harmful: if
`site` were ever unset, `Seo.astro` and `robots.txt.ts` would silently emit the
placeholder instead of failing. And the assertions' `SITE_URL` constant was
independent of the config, so a mismatch would have produced sitemap failures
that look like content bugs.

**Change:**
- `astro.config.mjs`: `SITE_URL` now reads the `SITE_URL` environment variable
  (trailing slashes trimmed) with the placeholder as a local-build fallback. One
  place to set the domain. The sitemap `filter()` now compares
  `new URL(page).pathname` instead of string-replacing `SITE_URL` out of the
  page URL, so it no longer depends on the origin string matching.
- `src/components/Seo.astro`, `src/pages/robots.txt.ts`: the placeholder
  fallbacks are gone. An unset `Astro.site` now throws with an actionable
  message instead of silently emitting wrong canonicals and a wrong sitemap
  pointer.
- `scripts/build-assertions.test.mjs`: imports `SITE_URL` from the config rather
  than hardcoding it, so the assertions and the build can never disagree about
  the origin. The `robots.txt` assertion builds its regex from that value.
- New assertion `no placeholder origin leaks into dist/ when SITE_URL is
  configured`: when `SITE_URL` is set, every `.html`/`.xml`/`.txt` in `dist/`
  must be free of `example.com`. Under the local placeholder default it skips.
- `docs/deploy.md`: the Pages table gains the `SITE_URL` env row as the only
  value the operator must set, and the deploy instructions now say to set the
  env var instead of editing files.

**Evidence:**
```
$ npm run build
02:04:10 [build] 11 page(s) built in 3.19s
02:04:10 [build] Complete!

$ npm test
ℹ tests 16 / ℹ pass 16 / ℹ fail 0    # validate-data
ℹ tests 15 / ℹ pass 15 / ℹ fail 0    # build assertions (incl. the new placeholder gate)
ℹ tests  1 / ℹ pass  1 / ℹ fail 0    # R7 scaling gate

$ npm run check
Result (14 files): 0 errors, 0 warnings, 0 hints

# The env var actually drives every emitted origin:
$ SITE_URL=https://astrfill.example.net npm run build
<loc>https://astrfill.example.net/de/notion-alternative/</loc>
Sitemap: https://astrfill.example.net/sitemap-index.xml
canonical" href="https://astrfill.example.net/en/slack-alternative/"

# And the new gate is not a no-op — it fails on a planted leak:
$ printf '<html>https://example.com/leaked</html>' > dist/leak-probe.html
$ SITE_URL=https://astrfill.example.net npm run test:build
✖ no placeholder origin leaks into dist/ when SITE_URL is configured
AssertionError: /root/astrfill/dist/leak-probe.html still contains the placeholder
origin "example.com" (SITE_URL is https://astrfill.example.net)
ℹ fail 1
```

**Next:** Unchanged and human-gated — affiliate enrollment submission (operator
account + payout details), the Cloudflare Pages connection, GSC property
verification. With this change the only deploy input is the `SITE_URL` env var.
`docs/deploy.md` carries the runbook for each. Next autonomous work is batch
volume: research and add validated, authored rows in `de` and `es` where the
gate shows demand, per R4.