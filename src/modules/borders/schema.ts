import { z } from "zod";

export const borderPostSearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
});

export const createBorderPostSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/, "Use 2–32 letters, numbers, hyphens or underscores."),
  name: z.string().trim().min(2).max(120),
});

export const updateBorderPostSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  active: z.boolean().optional(),
}).refine((data) => data.name !== undefined || data.active !== undefined, {
  message: "Provide a name or status change.",
});

export type BorderPostSearch = z.infer<typeof borderPostSearchSchema>;
export type CreateBorderPostInput = z.input<typeof createBorderPostSchema>;
export type UpdateBorderPostInput = z.input<typeof updateBorderPostSchema>;
