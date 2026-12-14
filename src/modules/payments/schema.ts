import { z } from "zod";

export const initiatePaymentSchema = z.object({
  assessmentId: z.uuid(),
  idempotencyKey: z.string().trim().min(8).max(100),
  contact: z.object({
    email: z.email().optional(),
    phone: z.string().trim().min(7).max(24).regex(/^\+?[0-9 ()-]+$/).optional(),
  }).refine((value) => Boolean(value.email || value.phone), "Enter the payer's email or phone for Pesapal checkout."),
});

export const pesapalNotificationSchema = z.object({
  OrderTrackingId: z.string().trim().min(1).max(120),
  OrderMerchantReference: z.string().trim().min(1).max(100),
  OrderNotificationType: z.string().trim().min(1).max(40),
});
