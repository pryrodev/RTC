import { z } from "zod";

export const recoverDeviceSchema = z.object({
  deviceId: z.uuid(),
  password: z.string().min(1).max(128),
  totpCode: z.string().regex(/^\d{6}$/),
});

export type RecoverDeviceInput = z.infer<typeof recoverDeviceSchema>;
