import { z } from "zod";

const optionalPhoneSchema = z.string().trim().max(30).refine(
  (value) => value === "" || /^\+?[0-9][0-9\s().-]{5,23}$/.test(value),
  "Enter a valid phone number or leave the field empty.",
).optional();

export const operatorSearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
});

export const createOperatorSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.email().trim().toLowerCase(),
  phone: optionalPhoneSchema,
  password: z.string().min(12).max(128),
  borderPostIds: z.array(z.uuid()).min(1).max(30),
}).refine((data) => new Set(data.borderPostIds).size === data.borderPostIds.length, {
  message: "Select each border post only once.",
  path: ["borderPostIds"],
});

export const updateOperatorSchema = z.object({
  userId: z.string().min(1).max(128),
  phone: optionalPhoneSchema,
  active: z.boolean().optional(),
  borderPostIds: z.array(z.uuid()).min(1).max(30).optional(),
}).refine((data) => data.active !== undefined || data.borderPostIds !== undefined, {
  message: "Provide a phone number, account status or border assignment change.",
}).refine((data) => !data.borderPostIds || new Set(data.borderPostIds).size === data.borderPostIds.length, {
  message: "Select each border post only once.",
  path: ["borderPostIds"],
});

export type OperatorSearch = z.infer<typeof operatorSearchSchema>;
export type CreateOperatorInput = z.infer<typeof createOperatorSchema>;
export type UpdateOperatorInput = z.infer<typeof updateOperatorSchema>;
