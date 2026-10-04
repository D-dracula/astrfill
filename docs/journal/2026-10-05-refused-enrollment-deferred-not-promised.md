# Run journal

## 2026-10-05 — a refused affiliate application was published as a pending one

**Goal:** Ninth audit pass. U1–U3 are done and U4's remaining steps are human-gated
(enrollment, Cloudflare, GSC), so the autonomous surface is again the shipped
artifact. The previous pass built the `approved` enrollment state — the one the
operator's next action produces. This pass asked about the *other* outcome of that
same action.

**Finding:** `affiliate_enrollment` has three values: `pending`, `approved`,
`rejected`. Every committed row is `pending`, and the whole repo treated the third
as decorative. A rejection is what U4 step 1 is most likely to produce — the plan
records "a new site may be rejected by affiliate programs" as a named risk, and
`docs/affiliate-shortlist.md` already lists programs with traffic floors the site
cannot meet.

Probed by flipping every `de` row to `rejected` and building. Exit 0, "11 page(s)
built":

```
de hub exists: true
sitemap mentions /de/: true
https://example.com/de/
https://example.com/de/notion-alternative/
--- de page state ---
noindex: false
cta inert: true
notice: "Registrierung ausstehend: Dieser Affiliate-Link wird aktiv, sobald das
         Affiliate-Konto genehmigt ist."
root picker links /de/: true
```

Three false statements in one build:

1. **A refusal rendered as an application in progress.** The notice came from
   `data.enrollment !== 'approved'`, which cannot tell "waiting" from "denied". The
   German page promised the referral link would activate on approval — an approval
   that had already been given.
2. **The locale kept serving.** `localesWithProgram` read `affiliate_program` and
   the candidate shortlist, never the enrollment status, so German pages stayed
   indexable and in the sitemap with nothing accepting the language. R2 admits a
   language only when "an affiliate program **accepting** that language exists";
   AE2 defers it otherwise.
3. **A refusal could have rendered a live sponsored link.** `affiliateLive` keyed
   off `isLiveAffiliateUrl(affiliate_url)` alone, so a rejected row carrying the URL
   it was refused *for* would produce a working `rel="sponsored"` CTA and an
   `Offer` node for a program that pays nothing. Nothing forbade that pairing —
   `assertValidRows` only checked the reverse (`approved` may not hold a token).

Nothing could see it: all committed rows are `pending`, so the rejected branch had
never been rendered by a test, a build, or a probe in any prior pass.

**Change:**
- `scripts/validate-data.mjs`: `localesWithProgram` counts a locale only when some
  claiming row's enrollment is not `rejected` — a fully-refused locale is deferred
  under R2/AE2, while a *partially* refused one still serves, because R2 is per
  language and one refusal is not a verdict on the next application. `assertValidRows`
  refuses a `rejected` row holding a live URL.
- `src/pages/[locale]/[...slug].astro`: `affiliateLive` requires
  `enrollment === 'approved'`; `data-cta-state` is `enrollment-rejected` for a
  refusal; the notice renders `enrollmentRejected` instead of promising activation.
- `src/i18n/ui.mjs`: new `enrollmentRejected` in all three locales. It is a
  separate string rather than a variant of `enrollmentPending` because the pending
  copy makes a promise about the future, which is precisely what a refusal falsifies.
- `scripts/validate-data.test.mjs`: two tests — the refused-locale deferral (plus the
  partial case) and the live-URL-on-a-refused-row refusal.
- `scripts/build-assertions.test.mjs`: the CTA assertion now derives the expected
  state from the row and asserts the page states *only* its own status. It had
  hardcoded `data-cta-state="enrollment-pending"`, so it would have passed on the
  defect above.
- `scripts/scaling-spot-check.test.mjs`: two isolated-build gates — a refused row in
  a served locale (disclosure, no sponsored CTA, neighbours unaffected) and a
  refused-only locale (no route, no sitemap entry, no picker link, no `hreflang`).

**Fixture correction:** the first draft of the partial test probed `de`, which holds
a single row and cannot express "partly refused" — the test failed on its own
premise, not on the code. It now probes `en` (three rows). The committed table being
too small to express a state is the same blind spot this pass is about, one level
up: `de`'s single row is why the refusal was invisible.

**Falsification:** reinstalled the pre-fix behaviour at both halves (gate ignoring
enrollment, template keying `affiliateLive` off the URL alone, notice back to
`!== 'approved'`) and both levels failed:

```
$ node --test scripts/validate-data.test.mjs
✖ a locale whose every enrollment was rejected is deferred under R2 (AE2)
✖ a rejected row may not hold the live URL it was refused for
ℹ tests 24 / ℹ pass 22 / ℹ fail 2

$ node --test scripts/scaling-spot-check.test.mjs
✔ adding a qualified row yields a new URL with no template edits (R7 scaling gate)
✔ a hub-less locale builds its pages without linking the missing hub
✖ a refused enrollment is disclosed as a refusal, not as a pending application
✖ a locale with only refusals is deferred entirely (R2/AE2)
✔ approved enrollment turns the CTA into a live sponsored link (R8/U4 step 1)
ℹ tests 5 / ℹ pass 3 / ℹ fail 2
```

Note the last line: the pre-existing gates stayed green. They could not have failed,
because the committed table has no refused row.

Restored: 24/24, 36/36, 5/5.

**Evidence:**
```
$ npm run build
00:14:43 [build] 11 page(s) built in 3.96s
00:14:43 [build] Complete!

$ npm test
ℹ tests 24 / ℹ pass 24 / ℹ fail 0    # validate-data (was 22)
ℹ tests 36 / ℹ pass 36 / ℹ fail 0    # build assertions
ℹ tests  5 / ℹ pass  5 / ℹ fail 0    # isolated-build gates (was 3)
  ✔ a refused enrollment is disclosed as a refusal, not as a pending application (R2/R8/U4 step 1)
  ✔ a locale with only refusals is deferred entirely (R2/AE2)

$ npm run check
Result (15 files):
- 0 errors / - 0 warnings / - 0 hints
```

**Next:** Unchanged human gates — affiliate enrollment (Typeform first, then ClickUp
via PartnerStack; `de` has Awin's German publisher programme as evidenced open
signup), Cloudflare Pages, GSC verification, real `SITE_URL` before first deploy;
runbook in `docs/deploy.md`. This run makes the *refusal* branch of that step safe to
hit: a rejection now defers the language rather than shipping an indexable page
that promises the approval was coming. Under R4 the remaining autonomous work is
batch volume toward 30–50 pages, gated on real `demand_monthly` values from Google
Keyword Planner's free tier (KTD7), which needs a Google Ads account from the
operator.

Pattern worth carrying forward, now six for six: every defect found by this audit
lived in a *state* rather than in the path the committed table exercises. The
committed table is 8 rows and cannot express most of the configurations the pipeline
must survive. Probing a *copy* of the data with one field changed reaches them;
reading the table does not.