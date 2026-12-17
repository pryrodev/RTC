import { z } from "zod";

export const deviceSearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "enrolled", "approved", "revoked"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
});

export const createDeviceSchema = z.object({
  label: z.string().trim().min(2).max(120),
  serialNumber: z.string().trim().toUpperCase().min(2).max(100),
  manufacturer: z.string().trim().max(100).optional(),
  model: z.string().trim().max(100).optional(),
});

export const activateDeviceSchema = z.object({
  deviceCredential: z.string().refine(
    (value) => /^\d{6}$/.test(value) || /^[A-Za-z0-9_-]{43}$/.test(value),
    "Enter the six-digit numeric activation code.",
  ),
});

export const updateDeviceSchema = z.discriminatedUnion("action", [
  z.object({ id: z.uuid(), action: z.literal("approve") }),
  z.object({ id: z.uuid(), action: z.literal("revoke") }),
  z.object({ id: z.uuid(), action: z.literal("reissue-code") }),
  z.object({ id: z.uuid(), action: z.literal("assign"), borderPostId: z.uuid() }),
]);

export type DeviceSearch = z.infer<typeof deviceSearchSchema>;
export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>;
