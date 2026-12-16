import { apiRequest } from "@/lib/api-client";

export type OperatorPaymentRefresh = {
  data: {
    status: string;
    verificationStatus: string;
    receipt: { id: string; receiptNumber: string } | null;
    operation: { id: string; status: string } | null;
  };
};

export async function refreshOperatorPayment(attemptId: string) {
  return apiRequest<OperatorPaymentRefresh>(`/api/operator/payments/${attemptId}/refresh`, { method: "POST" });
}
