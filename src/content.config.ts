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
    affiliate_url: z.string().min(1),
  }),
});

export const collections = { tools };