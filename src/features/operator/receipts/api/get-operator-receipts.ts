import { apiRequest } from "@/lib/api-client";

export type OperatorReceiptRow = {
  id: string;
  receiptNumber: string;
  paymentAttemptId: string;
  paymentReference: string;
  operationReference: string;
  vehiclePlate: string;
  borderPost: string;
  amount: string;
  currency: string;
  method: string;
  issuedAt: string;
};

export type OperatorReceiptListData = {
  rows: OperatorReceiptRow[];
  total: number;
  confirmedTotalsByCurrency: Array<{ currency: string; amount: string }>;
  page: number;
  pageCount: number;
};

export async function getOperatorReceipts(filters: { q: string; from: string; to: string; page: number }, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(filters.page) });
  if (filters.q) params.set("q", filters.q);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  return apiRequest<OperatorReceiptListData>(`/api/operator/receipts?${params}`, { signal });
}
