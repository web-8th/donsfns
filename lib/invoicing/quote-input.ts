import { z } from 'zod';

// Admin quote form payload. Totals are always recomputed on the server.
export const lineItemSchema = z.object({
  description: z.string().trim().min(1),
  quantity: z.number().nonnegative(),
  rate: z.number(), // negative allowed for discounts and credits
  amount: z.number(),
  length_in: z.number().int().positive().nullish(),
  length_cm: z.number().int().positive().nullish(),
  hide_rate: z.boolean().optional(),
});

export const quoteInputSchema = z.object({
  client_id: z.string().uuid(),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  line_items: z.array(lineItemSchema).min(1),
  tax_rate: z.number().min(0).max(1),
  gst_exempt: z.boolean(),
  notes: z.string().nullish(),
  sketches: z
    .array(
      z.object({
        path: z.string().startsWith('sketches/'),
        name: z.string(),
        type: z.string(),
        sha256: z.string(),
        width: z.number().optional(),
        height: z.number().optional(),
      })
    )
    .default([]),
  cost_items: z
    .array(
      z.object({
        description: z.string().trim().min(1),
        supplier: z.string().nullish(),
        cost: z.number().min(0),
        multiplier: z.number().min(0),
        markup_pct: z.number().min(0),
        notes: z.string().nullish(),
      })
    )
    .default([]),
});

export type QuoteInput = z.infer<typeof quoteInputSchema>;
