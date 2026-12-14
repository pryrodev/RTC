import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn(), initiate: vi.fn(), verify: vi.fn() }));
vi.mock("@/modules/auth/api-access", () => ({ getBorderOperatorApiAccess: mocks.access }));
vi.mock("@/modules/payments/service", () => ({ initiatePayment: mocks.initiate, verifyPesapalNotification: mocks.verify }));

import { POST as initiate } from "@/app/api/operator/assessments/[id]/payments/route";
import { GET as ipn } from "@/app/api/pesapal/ipn/route";

describe("payment API security and input validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.access.mockResolvedValue({ denial: Response.json({ error: "Forbidden" }, { status: 403 }) });
    mocks.verify.mockResolvedValue({ matched: true, verified: true, status: "VERIFIED_PAID" });
  });

  it("denies checkout before calling the payment service when operator access fails", async () => {
    const request = new Request("http://localhost/api/operator/assessments/00000000-0000-4000-8000-000000000000/payments", { method: "POST", headers: { "Idempotency-Key": "stable-key-123" }, body: JSON.stringify({ contact: { email: "payer@example.com" } }) });
    const response = await initiate(request, { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000000" }) });
    if (!response) throw new Error("Expected an API response.");
    expect(response.status).toBe(403);
    expect(mocks.initiate).not.toHaveBeenCalled();
  });

  it("requires a payer contact and idempotency key", async () => {
    mocks.access.mockResolvedValue({ actorUserId: "operator-1", borderPostId: "border-1", deviceId: "device-1" });
    const request = new Request("http://localhost/api/operator/assessments/00000000-0000-4000-8000-000000000000/payments", { method: "POST", body: JSON.stringify({ contact: {} }) });
    const response = await initiate(request, { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000000" }) });
    if (!response) throw new Error("Expected an API response.");
    expect(response.status).toBe(422);
    expect(mocks.initiate).not.toHaveBeenCalled();
  });

  it("validates IPN query fields before provider verification", async () => {
    const response = await ipn(new Request("https://rtc.example/api/pesapal/ipn?OrderTrackingId=x"));
    expect(response.status).toBe(500);
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("independently verifies valid IPN notifications", async () => {
    const response = await ipn(new Request("https://rtc.example/api/pesapal/ipn?OrderTrackingId=t-1&OrderMerchantReference=m-1&OrderNotificationType=IPNCHANGE"));
    expect(response.status).toBe(200);
    expect(mocks.verify).toHaveBeenCalledWith({ trackingId: "t-1", merchantReference: "m-1", notificationType: "IPNCHANGE" });
  });
});
