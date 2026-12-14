import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/postgresql/client";
import { evaluateProviderTransaction } from "@/modules/payments/verification";

const expected = { amount: new Prisma.Decimal("1250.500000"), currency: "RWF", merchantReference: "RTC-merchant-1", trackingId: "pesapal-track-1" };
function provider(overrides: Record<string, unknown> = {}) {
  return { trackingId: expected.trackingId, merchantReference: expected.merchantReference, status: "COMPLETED", statusCode: "1", amount: "1250.5", currency: "RWF", method: "CARD", confirmationCode: "CONFIRM-1", ...overrides } as Parameters<typeof evaluateProviderTransaction>[1];
}

describe("Pesapal transaction verification", () => {
  it("accepts only exact completed amount, currency and references", () => {
    expect(evaluateProviderTransaction(expected, provider())).toMatchObject({ status: "VERIFIED_PAID", verificationStatus: "VERIFIED", mismatch: false });
  });
  it("flags amount or currency mismatches for review", () => {
    expect(evaluateProviderTransaction(expected, provider({ amount: "1250.51" }))).toMatchObject({ status: "REVIEW_REQUIRED", verificationStatus: "MISMATCH", mismatch: true });
    expect(evaluateProviderTransaction(expected, provider({ currency: "KES" }))).toMatchObject({ status: "REVIEW_REQUIRED", verificationStatus: "MISMATCH", mismatch: true });
  });
  it("flags merchant reference or provider tracking mismatches", () => {
    expect(evaluateProviderTransaction(expected, provider({ merchantReference: "other" }))).toMatchObject({ status: "REVIEW_REQUIRED", mismatch: true });
    expect(evaluateProviderTransaction(expected, provider({ trackingId: "other" }))).toMatchObject({ status: "REVIEW_REQUIRED", mismatch: true });
  });
  it("maps documented failed and reversed statuses without treating them as collected revenue", () => {
    expect(evaluateProviderTransaction(expected, provider({ status: "FAILED" })).status).toBe("FAILED");
    expect(evaluateProviderTransaction(expected, provider({ status: "REVERSED" })).status).toBe("REVERSED");
  });
  it("keeps unknown statuses in review", () => {
    expect(evaluateProviderTransaction(expected, provider({ status: "SOMETHING_NEW" }))).toMatchObject({ status: "REVIEW_REQUIRED", verificationStatus: "ERROR" });
  });
});
