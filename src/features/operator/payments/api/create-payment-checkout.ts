import { apiRequest } from "@/lib/api-client";

export async function createPaymentCheckout(input: { assessmentId: string; idempotencyKey: string; contact: { email?: string; phone?: string } }) {
  return apiRequest<{ data?: { attemptId?: string; checkoutUrl?: string }; error?: string }>(`/api/operator/assessments/${input.assessmentId}/payments`, {
    method: "POST",
    headers: { "Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify({ contact: input.contact }),
  });
}
