import { z } from "zod";

const receiptDate = z.union([z.literal(""), z.iso.date()]).optional().transform((value) => value || undefined);

export const operatorReceiptListQuerySchema = z.object({
  q: z.string().trim().max(100).default(""),
  from: receiptDate,
  to: receiptDate,
  page: z.coerce.number().int().min(1).max(100_000).default(1),
}).superRefine((value, context) => {
  if (value.from && value.to && value.to < value.from) {
    context.addIssue({ code: "custom", path: ["to"], message: "End date must not come before the start date." });
  }
});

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
