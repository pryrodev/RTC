import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), audit: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));

import { Prisma } from "@/generated/postgresql/client";
import { approveTaxRule } from "@/modules/tax-rules/service";

const categoryId = "63ee8a75-f3bf-4922-9b68-9ca50c761c29";
const taxTypeId = "d18fc889-0f9d-46ba-a898-15fc8b9f7016";
const draft = {
  id: "a5bb3ee6-5b8e-4c3d-8f20-6c00470da646", ruleIdentityId: "identity-1", status: "DRAFT", categoryId, movementType: "ENTRY", version: 1,
  currency: "RWF", currencyCode: "RWF", amount: new Prisma.Decimal("125.50"), effectiveFrom: new Date("2027-01-01T00:00:00Z"), effectiveTo: null,
  registrationCountryScope: "LOCAL", includedCountries: [], excludedCountries: [], movementDirection: "ENTRY",
  minimumGrossWeight: null, maximumGrossWeight: null, minimumAxleCount: null, maximumAxleCount: null, vehicleUsage: null,
  trailerConfiguration: null, legalReference: "Approved source ref", createdById: "creator", approvedAt: null,
  createdAt: new Date("2026-12-11T00:00:00.000Z"), updatedAt: new Date("2026-12-11T00:00:00.000Z"),
  identity: { id: "identity-1", createdById: "creator", taxTypeId, taxType: { id: taxTypeId, allowStacking: false } },
  category: { active: true, group: { active: true } },
};

describe("tax rule approval", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue(draft);
    mocks.findMany.mockResolvedValue([]);
    mocks.update.mockResolvedValue({ ...draft, status: "APPROVED", approvedById: "approver", approvedAt: new Date("2026-12-11T00:00:00Z") });
    mocks.transaction.mockImplementation((callback: (tx: unknown) => unknown) => {
      return callback({ taxRule: { findUnique: mocks.findUnique, findMany: mocks.findMany, update: mocks.update }, auditLog: { create: mocks.audit } });
    });
  });

  it("approves a draft only in a serializable transaction", async () => {
    await approveTaxRule(draft.id, "approver", "Reviewed source and eligibility.", true);
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: draft.id }, data: expect.objectContaining({ status: "APPROVED", approvedById: "approver" }) }));
  });

  it("allows a Central Admin to approve a draft they created for the MVP", async () => {
    mocks.findUnique.mockResolvedValue({ ...draft, createdById: "approver", identity: { ...draft.identity, createdById: "approver" } });
    await expect(approveTaxRule(draft.id, "approver", "Reviewed source.", true)).resolves.toMatchObject({ status: "APPROVED" });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: draft.id }, data: expect.objectContaining({ status: "APPROVED", approvedById: "approver" }) }));
  });

  it("blocks overlapping rules for the same tax type and eligibility period", async () => {
    mocks.findMany.mockResolvedValue([{ ...draft, id: "other-rule", ruleIdentityId: "other-identity", identity: { ...draft.identity, id: "other-identity" } }]);
    await expect(approveTaxRule(draft.id, "approver", "Reviewed source.", true)).rejects.toMatchObject({ code: "RULE_CONFLICT" });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("allows non-overlapping effective periods", async () => {
    mocks.findMany.mockResolvedValue([{ ...draft, id: "past", ruleIdentityId: "other-identity", effectiveTo: new Date("2026-12-31T00:00:00Z"), identity: { ...draft.identity, id: "other-identity" } }]);
    await expect(approveTaxRule(draft.id, "approver", "Reviewed source.", true)).resolves.toMatchObject({ status: "APPROVED" });
  });
});
