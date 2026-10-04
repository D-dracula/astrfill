# Run journal

## 2026-10-04 — an unauthored page could be indexable, i.e. an empty "comparison"

**Goal:** Eighth audit pass. The previous run stopped pages claiming sources they
did not render; this run asks which pages are allowed into the sitemap at all.

**Finding:** `content` is optional in the schema — the validation script's own docs
say "a row qualifies on demand alone and is authored separately" — and `qualifyRow`
computed `indexable` from demand and the affiliate program alone. So a row above
INDEX_MIN with no authored content produced a page that was:

- in the sitemap,
- linked from the root picker, its hub and its siblings,
- carrying `noindex` nowhere, canonical and hreflang intact,

and whose entire body was a title, a demand sentence and an affiliate disclosure. No
shortlist, no FAQ, no sources. Probe (`es-granola-alternativa` at demand 900, content
removed) rendered exactly that: an indexable page advertising itself as
"Alternativas gratuitas y de pago de Granola comparadas por transcripción, precio y
soporte en escritorio" — compared by transcription, price and desktop support — with
nothing on the page about any of the three.

This is the failure mode the whole project exists to avoid, and R5 already states the
rule ("Hermes performs the research and writes all content for each batch"). It was
simply not wired into `indexable`.

Nothing caught it: the R5 assertion iterates *authored* rows, so an unauthored row
was outside its scope by construction — and every committed row is authored.

**Change:**
- `scripts/validate-data.mjs`: `indexable` now also requires authored content, with a
  new `has_content` flag and an `excluded_reason` that says so. The row still
  `qualified` — PAGE_MIN still earns it a page, and a later batch can author it and
  watch it index with no template edit.
- `scripts/validate-data.test.mjs`: the shared fixture gained authored content (it
  models a row that should index), plus a test that an unauthored row qualifies but
  does not index, and one that names the reason.
- `scripts/scaling-spot-check.test.mjs`: the synthetic scaling row gained content, so
  the R7 claim — a new URL reaching the sitemap — still holds under the stricter gate.
- `scripts/build-assertions.test.mjs`: new test `no indexable page is a stub: it is a
  comparison with cited prices (R5)` asserting against the artifact rather than the
  decision: every sitemap URL renders its picks' pricing, its FAQ and its sources
  heading, and carries more than 1200 characters of text.

**Falsification:** reverted the gate requirement alone and the committed suites passed
36/36 — correct, since every committed row is authored, but it means the assertion
needs the drift to bite. Second run installed the real drift (requirement removed +
unauthored indexable row) and three assertions failed, including
`no indexable page is a stub` at the build level and
`row with demand but no authored content is not indexable (R5)` at the data level.
Restored: 36/36, 22/22, 3/3.

**Evidence:**
```
$ npm run build
22:22 [build] 11 page(s) built / Complete!

$ npm test
ℹ tests 22 / ℹ pass 22 / ℹ fail 0    # validate-data (was 21)
ℹ tests 36 / ℹ pass 36 / ℹ fail 0    # build assertions (was 35)
  ✔ no indexable page is a stub: it is a comparison with cited prices (R5)
ℹ tests  3 / ℹ pass  3 / ℹ fail 0    # build-in-isolation gates

$ npm run check
- 0 errors / - 0 warnings / - 0 hints

$ probe (es-granola at demand 900, content removed)
before: in sitemap, linked from hub + root, body = title + demand + disclosure
after:  noindex, out of the sitemap, out of the link graph

$ falsification (requirement removed + unauthored indexable row)
✖ no indexable page is a stub: it is a comparison with cited prices (R5) (37.79ms)
✖ row with demand but no authored content is not indexable (R5) (1.86ms)
ℹ tests 36 / ℹ pass 33 / ℹ fail 3   (validate-data: 22 / 21 / 1)
```

**Next:** Unchanged human gates — affiliate enrollment (Typeform, then ClickUp via
PartnerStack), Cloudflare Pages, GSC verification, real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is batch
volume toward 30–50 pages, gated on real `demand_monthly` values from Google Keyword
Planner's free tier (KTD7), which needs a Google Ads account from the operator.

A note for the record, since the operator raised it: the enrollment step is the one
place where autonomous work would reach a real external account, so it stays a
human gate, not a code change.