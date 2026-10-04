import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * The tools data table (KTD3). One row = one `[locale × tool × need]` page.
 * Validation flags (`qualified`, `indexable`) are not stored here — they are
 * computed by `scripts/validate-data.mjs` (KTD8) and re-derived at build time.
 */
const tools = defineCollection({
  loader: file('data/tools.json'),
  schema: z.object({
    id: z.string(),
    locale: z.string().min(2),
    tool: z.string().min(1),
    tool_slug: z.string().regex(/^[a-z0-9-]+$/),
    need: z.string().min(1),
    need_slug: z.string().regex(/^[a-z0-9-]+$/),
    slug: z.string().regex(/^[a-z0-9-/]+$/),
    title: z.string().min(1),
    description: z.string().min(1),
    demand_monthly: z.number().int().nonnegative(),
    demand_source: z.string().min(1),
    affiliate_program: z.string().nullable(),
    affiliate_program_source: z.string().min(1),
    /** `pending` until an operator submits the application with real account details. */
    affiliate_enrollment: z.enum(['pending', 'approved', 'rejected']),
    affiliate_candidates: z.object({
      shortlist: z
        .array(
          z.object({
            program: z.string().min(1),
            commission: z.string().min(1),
            approval: z.string().min(1),
            note: z.string().min(1),
            apply_url: z.url(),
          }),
        )
        // Empty is legitimate only for a locale deferred under R2 (no verified program),
        // which the validation script enforces against `affiliate_program`.
        ,
      rejected_for_launch: z.array(
        z.object({ program: z.string().min(1), reason: z.string().min(1) }),
      ),
    }),
    /**
     * A real tracking URL, or — while enrollment is still `pending` — this row's
     * own `PLACEHOLDER-<id>` token. The union is explicit rather than
     * `z.string().min(1)` because a bare placeholder used to satisfy every
     * structural check and then ship as a clickable `rel="sponsored"` CTA
     * resolving to a 404 on our own domain. `scripts/validate-data.mjs` enforces
     * the cross-field half (an `approved` row may not hold the token).
     */
    affiliate_url: z
      .string()
      .refine(
        (value) => value.startsWith('PLACEHOLDER-') || z.url().safeParse(value).success,
        'affiliate_url must be an absolute URL or a PLACEHOLDER-<id> token',
      ),
    /** Written by Hermes for the U4 sample batch; absent until a row is authored. */
    content: z
      .object({
        intro: z.string().min(1),
        picks: z
          .array(
            z.object({
              name: z.string().min(1),
              url: z.url(),
              pricing: z.string().min(1),
              best_for: z.string().min(1),
            }),
          )
          .min(2),
        faq: z
          .array(z.object({ q: z.string().min(1), a: z.string().min(1) }))
          .min(2),
        sources: z
          .array(
            z.object({
              label: z.string().min(1),
              url: z.url(),
              retrieved: z.string().min(1),
            }),
          )
          .min(1),
      })
      .optional(),
  }),
});

export const collections = { tools };