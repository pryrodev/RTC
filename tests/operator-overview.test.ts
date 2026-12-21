import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ operationGroupBy: vi.fn(), paymentGroupBy: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  borderOperation: { groupBy: mocks.operationGroupBy },
  paymentAttempt: { groupBy: mocks.paymentGroupBy },
} }));

import { getOperatorOverview } from "@/modules/operations/operator-overview-service";

function group(key: string, value: string, count: number) {
  return [{ [key]: value, _count: { _all: count } }];
}

describe("operator overview analytics", () => {
  beforeEach(() => vi.clearAllMocks());

  it("aggregates daily movement and statuses for only the signed-in operator and border", async () => {
    mocks.operationGroupBy
      .mockResolvedValueOnce([...group("status", "READY_FOR_CLEARANCE", 4), ...group("status", "AWAITING_PAYMENT", 2)])
      .mockResolvedValueOnce([...group("status", "READY_FOR_CLEARANCE", 1), ...group("status", "INITIATED", 2)])
      .mockResolvedValueOnce([...group("status", "AWAITING_PAYMENT", 3), ...group("status", "UNDER_REVIEW", 1)])
      .mockResolvedValueOnce(group("movementDirection", "ENTRY", 2))
      .mockResolvedValueOnce(group("movementDirection", "EXIT", 1))
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(group("movementDirection", "ENTRY", 3))
      .mockResolvedValueOnce(group("movementDirection", "EXIT", 2))
      .mockResolvedValueOnce(group("movementDirection", "ENTRY", 1))
      .mockResolvedValueOnce(group("movementDirection", "EXIT", 1));
    mocks.paymentGroupBy.mockResolvedValue([...group("status", "VERIFIED_PAID", 2), ...group("status", "PENDING", 1)]);

    const result = await getOperatorOverview("operator-1", "border-1");

    expect(result.totals).toMatchObject({
      operationsToday: 3,
      paymentCompleteToday: 1,
      operationsInPeriod: 6,
      entriesInPeriod: 6,
      exitsInPeriod: 4,
      awaitingPayment: 3,
      underReview: 1,
      paymentCompleteInPeriod: 4,
    });
    expect(result.activity).toHaveLength(7);
    expect(result.operationStatuses).toContainEqual({ name: "AWAITING_PAYMENT", count: 2 });
    expect(result.paymentStatuses).toContainEqual({ name: "VERIFIED_PAID", count: 2 });
    for (const call of mocks.operationGroupBy.mock.calls) {
      expect(call[0].where).toMatchObject({ operatorUserId: "operator-1", borderPostId: "border-1" });
    }
    expect(mocks.paymentGroupBy.mock.calls[0][0].where.assessment.is.operation.is).toMatchObject({ operatorUserId: "operator-1", borderPostId: "border-1" });
  });

  it("returns zero-filled daily series and empty charts when there is no activity", async () => {
    mocks.operationGroupBy.mockResolvedValue([]);
    mocks.paymentGroupBy.mockResolvedValue([]);

    const result = await getOperatorOverview("operator-1", "border-1");

    expect(result.totals.operationsToday).toBe(0);
    expect(result.activity).toHaveLength(7);
    expect(result.activity.every((day) => day.entries === 0 && day.exits === 0)).toBe(true);
    expect(result.operationStatuses).toEqual([]);
    expect(result.paymentStatuses).toEqual([]);
  });
});
