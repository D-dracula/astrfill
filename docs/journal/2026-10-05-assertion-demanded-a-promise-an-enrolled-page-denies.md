# An assertion demanded a promise an enrolled page denies (R8 / U4 step 1)

**Unit:** U3 hardening — the assertion layer, not the template. The template was
already correct; the gate that polices it was not.

## Finding

The three-state enrollment split added in `636a298` was implemented in
`src/pages/[locale]/[...slug].astro` (approved → live anchor, rejected →
refusal notice, pending → pending notice). The build-assertion suite was not
updated with it. `enrollmentPending` stayed inside `PAGE_CHROME_KEYS`, which
`every serving locale has its own UI chrome` and
`a non-English page ships no English UI chrome` iterate for every non-English
locale. Both therefore demanded the pending sentence — *"this referral link
activates once the affiliate account is approved"* — on **every** localized
page, including approved ones.

So the gate asserted the exact defect the previous run fixed, from the other
direction: the template stopped promising activation on an enrolled page, and
the test then failed if it did not promise it. The first real enrollment —
U4 step 1, the one thing the plan is waiting on — would have failed the suite
and invited a "fix" that reintroduced the false promise.

The committed table is all `pending`, so this state is unreachable by reading
`data/tools.json`. Eighth consecutive instance of the pattern.

## Evidence

Falsification probe: isolated copy, `es-slack-alternativa` set to `approved`
with a live URL, real `astro build`, then the assertion suite under both key
lists.

```
approved /es/ page renders "Enrollment pending"-style notice : false
approved /es/ page renders a sponsored live CTA              : true

--- NEW logic (pending/rejected split): pass 36 / fail 0

--- OLD logic (enrollmentPending demanded on every page): pass 35 / fail 1
    ✖ a non-English page ships no English UI chrome (KD5/R2)
```

The new gate is falsified by the old logic, so it is not vacuous. Under the
old logic the suite demanded the false promise and the correct template failed.

## Change

`scripts/build-assertions.test.mjs` only — no production code moved:

- `enrollmentPending` removed from `PAGE_CHROME_KEYS`; it joins
  `PENDING_CHROME_KEYS` alongside a new `REJECTED_CHROME_KEYS`.
- The untranslated-string scan now checks both enrollment strings against the
  English table, so a copied-paste locale table is still caught.
- `a non-English page ships no English UI chrome` now demands exactly the
  notice the row's state belongs to, and asserts the *other* one is absent:
  pending ⇒ promise only, rejected ⇒ refusal only, approved ⇒ neither.

## Verification

```
$ npm run build
04:03:58 [build] 11 page(s) built in 3.45s
04:03:58 [build] Complete!

$ npm test
ℹ tests 25 / ℹ pass 25 / ℹ fail 0   # validate-data
ℹ tests 36 / ℹ pass 36 / ℹ fail 0   # build assertions
ℹ tests 6  / ℹ pass 6  / ℹ fail 0   # isolated-build gates

$ npm run check
- 0 errors
- 0 warnings
- 0 hints
```

## Next

Unchanged human gates — affiliate enrollment (Typeform first, then ClickUp via
PartnerStack; `de` has Awin's German publisher programme as evidenced open
signup), Cloudflare Pages, GSC verification, a real `SITE_URL` before first
deploy; runbook in `docs/deploy.md`. Under R4 the remaining autonomous work is
batch volume toward 30–50 pages, gated on real `demand_monthly` values from
Google Keyword Planner's free tier (KTD7), which needs a Google Ads account from
the operator.

Pattern worth carrying forward, now eight for eight: every defect lived in a
*state* the committed table cannot express. And a new variant — this one was in
the **gate**, not the site: a test tightened before a state existed will encode
the wrong truth about it, so a test change deserves the same falsification probe
as a template change.