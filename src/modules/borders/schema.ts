import { z } from "zod";

export const borderPostSearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
});

export function generateBorderPostCode(name: string) {
  const code = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32)
    .replace(/_+$/g, "");
  return code.length >= 2 ? code : "BORDER_POST";
}

export const createBorderPostSchema = z.object({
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
