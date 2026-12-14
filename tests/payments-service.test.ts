import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/postgresql/client";

const mocks = vi.hoisted(() => {
  const tx = {
    paymentAttempt: { findUnique: vi.fn(), update: vi.fn(), findFirst: vi.fn() },
    paymentEvent: { create: vi.fn() }, paymentVerification: { create: vi.fn() },
    paymentReconciliation: { create: vi.fn(), createMany: vi.fn() },
    receipt: { upsert: vi.fn() }, borderOperation: { updateMany: vi.fn() },
    operationEvent: { create: vi.fn() }, auditLog: { create: vi.fn() },
  };
  return { tx, attempt: { findFirst: vi.fn() }, providerStatus: vi.fn(), transaction: vi.fn() };
});
vi.mock("@/lib/prisma", () => ({ prisma: { paymentAttempt: mocks.attempt, $transaction: mocks.transaction } }));
vi.mock("@/modules/payments/provider", () => ({ pesapalPaymentProvider: { getTransactionStatus: mocks.providerStatus, createOrder: vi.fn() } }));

import { verifyPesapalNotification } from "@/modules/payments/service";

const payment = {
  id: "attempt-1", assessmentId: "assessment-1", provider: "PESAPAL", merchantReference: "RTC-merchant-1",
  providerTrackingId: "tracking-1", amount: new Prisma.Decimal("250.00"), currency: "RWF", status: "PENDING",
  verificationStatus: "PENDING", reconciliationStatus: "NOT_RECONCILED", assessment: { operation: {
    id: "operation-1", status: "AWAITING_PAYMENT", operatorUserId: "operator-1", borderPostId: "border-1",
  } }, receipt: null,
};
const notification = { trackingId: "tracking-1", merchantReference: "RTC-merchant-1", notificationType: "IPNCHANGE" };

describe("Pesapal payment verification lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.attempt.findFirst.mockResolvedValue(payment);
    mocks.providerStatus.mockResolvedValue({ trackingId: "tracking-1", merchantReference: "RTC-merchant-1", status: "COMPLETED", statusCode: "1", amount: "250", currency: "RWF", method: "CARD", confirmationCode: "confirmed-1" });
    mocks.transaction.mockImplementation(async (callback: (value: typeof mocks.tx) => unknown) => callback(mocks.tx));
    for (const group of Object.values(mocks.tx)) for (const method of Object.values(group)) if (typeof method === "function" && "mockResolvedValue" in method) (method as ReturnType<typeof vi.fn>).mockResolvedValue({});
    mocks.tx.paymentAttempt.findUnique.mockResolvedValue(payment);
    mocks.tx.paymentAttempt.findFirst.mockResolvedValue(null);
  });

  it("issues one receipt and readies the operation only for a matching provider completion", async () => {
    const result = await verifyPesapalNotification(notification);
    expect(result).toMatchObject({ matched: true, verified: true, status: "VERIFIED_PAID" });
    expect(mocks.tx.receipt.upsert).toHaveBeenCalledOnce();
    expect(mocks.tx.borderOperation.updateMany).toHaveBeenCalledWith({ where: { id: "operation-1", status: "AWAITING_PAYMENT" }, data: { status: "READY_FOR_CLEARANCE" } });
    expect(mocks.tx.operationEvent.create).toHaveBeenCalledOnce();
  });

  it("does not issue a receipt when the provider reports a different amount", async () => {
    mocks.providerStatus.mockResolvedValue({ ...await mocks.providerStatus(), amount: "250.01" });
    const result = await verifyPesapalNotification(notification);
    expect(result).toMatchObject({ verified: false, status: "REVIEW_REQUIRED" });
    expect(mocks.tx.receipt.upsert).not.toHaveBeenCalled();
    expect(mocks.tx.paymentReconciliation.create).toHaveBeenCalledOnce();
    expect(mocks.tx.borderOperation.updateMany).not.toHaveBeenCalled();
  });

  it("does not issue a receipt for failed or reversed provider statuses", async () => {
    mocks.providerStatus.mockResolvedValue({ ...await mocks.providerStatus(), status: "FAILED", statusCode: "2" });
    const failed = await verifyPesapalNotification(notification);
    expect(failed).toMatchObject({ verified: false, status: "FAILED" });
    expect(mocks.tx.receipt.upsert).not.toHaveBeenCalled();
    vi.clearAllMocks();
    mocks.attempt.findFirst.mockResolvedValue(payment);
    mocks.providerStatus.mockResolvedValue({ trackingId: "tracking-1", merchantReference: "RTC-merchant-1", status: "REVERSED", statusCode: "3", amount: "250", currency: "RWF", method: "CARD", confirmationCode: "confirmed-1" });
    mocks.tx.paymentAttempt.findUnique.mockResolvedValue(payment);
    mocks.transaction.mockImplementation(async (callback: (value: typeof mocks.tx) => unknown) => callback(mocks.tx));
    for (const group of Object.values(mocks.tx)) for (const method of Object.values(group)) if (typeof method === "function" && "mockResolvedValue" in method) (method as ReturnType<typeof vi.fn>).mockResolvedValue({});
    mocks.tx.paymentAttempt.findUnique.mockResolvedValue(payment);
    const reversed = await verifyPesapalNotification(notification);
    expect(reversed).toMatchObject({ verified: false, status: "REVERSED" });
    expect(mocks.tx.receipt.upsert).not.toHaveBeenCalled();
    expect(mocks.tx.borderOperation.updateMany).toHaveBeenCalledWith({ where: { id: "operation-1", status: "AWAITING_PAYMENT" }, data: { status: "UNDER_REVIEW", reviewReason: expect.any(String) } });
  });

  it("does not update records for an unknown tracking and merchant reference pair", async () => {
    mocks.attempt.findFirst.mockResolvedValue(null);
    expect(await verifyPesapalNotification(notification)).toEqual({ matched: false });
    expect(mocks.providerStatus).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("treats repeated IPN delivery as idempotent and does not issue a second receipt", async () => {
    mocks.tx.paymentEvent.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("duplicate event", { code: "P2002", clientVersion: "test" }));
    const result = await verifyPesapalNotification(notification);
    expect(result).toMatchObject({ matched: true, verified: true });
    expect(mocks.tx.paymentVerification.create).not.toHaveBeenCalled();
    expect(mocks.tx.receipt.upsert).not.toHaveBeenCalled();
    expect(mocks.tx.paymentAttempt.update).not.toHaveBeenCalled();
  });

  it("preserves a second verified charge but flags overpayment for finance review", async () => {
    mocks.tx.paymentAttempt.findFirst.mockResolvedValue({ id: "prior-success" });
    mocks.tx.paymentAttempt.findUnique.mockResolvedValue({ ...payment, assessment: { operation: { ...payment.assessment.operation, status: "READY_FOR_CLEARANCE" } } });
    const result = await verifyPesapalNotification(notification);
    expect(result).toMatchObject({ matched: true, verified: true });
    expect(mocks.tx.receipt.upsert).toHaveBeenCalledOnce();
    expect(mocks.tx.paymentReconciliation.createMany).toHaveBeenCalledOnce();
    expect(mocks.tx.paymentAttempt.update).toHaveBeenCalledWith({ where: { id: "prior-success" }, data: { reconciliationStatus: "REVIEW_REQUIRED" } });
    expect(mocks.tx.borderOperation.updateMany).toHaveBeenCalledWith({ where: { id: "operation-1", status: "READY_FOR_CLEARANCE" }, data: { status: "UNDER_REVIEW", reviewReason: expect.any(String) } });
  });
});
