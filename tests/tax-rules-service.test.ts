import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  category: vi.fn(), rules: vi.fn(), exemptions: vi.fn(), assessmentFind: vi.fn(), assessmentCreate: vi.fn(),
  auditCreate: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  vehicleCategory: { findUnique: mocks.category },
  taxRule: { findMany: mocks.rules },
  taxExemption: { findMany: mocks.exemptions },
  taxAssessment: { findUnique: mocks.assessmentFind, create: mocks.assessmentCreate },
  $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback({ taxAssessment: { create: mocks.assessmentCreate }, auditLog: { create: mocks.auditCreate } })),
} }));

import { Prisma } from "@/generated/postgresql/client";
import { createTaxAssessmentSnapshot, simulateTaxAssessment } from "@/modules/tax-rules/calculation-service";
import { createTaxRuleSchema, taxSimulationSchema } from "@/modules/tax-rules/schema";

const categoryId = "63ee8a75-f3bf-4922-9b68-9ca50c761c29";
const taxTypeId = "d18fc889-0f9d-46ba-a898-15fc8b9f7016";
const baseRule = {
  id: "a5bb3ee6-5b8e-4c3d-8f20-6c00470da646", amount: new Prisma.Decimal("1250.25"), currency: "RWF",
  currencyRecord: { active: true, decimalPlaces: 2 }, effectiveFrom: new Date("2026-01-01T00:00:00.000Z"), effectiveTo: null, deactivatedAt: null,
  registrationCountryScope: "ALL", includedCountries: [], excludedCountries: [], movementDirection: "ENTRY",
  minimumGrossWeight: null, maximumGrossWeight: null, minimumAxleCount: null, maximumAxleCount: null,
  vehicleUsage: null, trailerConfiguration: null, calculationMethod: "FIXED", chargingFrequency: "PER_CROSSING",
  version: 1, approvedAt: new Date("2026-01-01T00:00:00.000Z"), legalReference: "Test reference",
  identity: { code: "ROAD_FEE", name: "Road fee", taxType: { id: taxTypeId, code: "ROAD", name: "Road fee", allowStacking: false, active: true } },
};
const input = { categoryId, registrationCountry: "RW", movementDirection: "ENTRY" as const, assessmentDate: "2026-12-11" };

describe("tax rule validation and simulation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.category.mockResolvedValue({ id: categoryId, active: true, group: { active: true } });
    mocks.rules.mockResolvedValue([baseRule]);
    mocks.exemptions.mockResolvedValue([]);
    mocks.assessmentFind.mockResolvedValue(null);
    mocks.assessmentCreate.mockImplementation(async ({ data }) => ({ id: "assessment-1", ...data }));
  });

  it("validates exact decimal rule input and rejects invalid date ranges", () => {
    const valid = createTaxRuleSchema.safeParse({ name: "Road fee", taxTypeId, categoryId, registrationCountryScope: "ALL", movementDirection: "ENTRY", currency: "RWF", amount: "1250.25", effectiveFrom: "2027-01-01", effectiveTo: null });
    expect(valid.success).toBe(true);
    const invalid = createTaxRuleSchema.safeParse({ name: "Road fee", taxTypeId, categoryId, registrationCountryScope: "ALL", movementDirection: "ENTRY", currency: "RWF", amount: "1e3", effectiveFrom: "2027-02-01", effectiveTo: "2027-01-01" });
    expect(invalid.success).toBe(false);
  });

  it("returns an exact decimal total for a matching approved rule", async () => {
    const result = await simulateTaxAssessment(input);
    expect(result).toMatchObject({ decision: "APPLICABLE", currency: "RWF", total: "1250.25", lines: [{ amount: "1250.25" }] });
  });

  it("applies an approved tax-type exemption without inventing a rate", async () => {
    mocks.exemptions.mockResolvedValue([{ id: "e", name: "Approved exemption", registrationCountryScope: "LOCAL", includedCountries: [], excludedCountries: [], effectiveFrom: new Date("2026-01-01Z"), effectiveTo: null, applicableTaxTypes: [{ taxTypeId }] }]);
    const result = await simulateTaxAssessment(input);
    expect(result).toMatchObject({ decision: "EXEMPT", total: "0", lines: [{ amount: "0", exemptedBy: "Approved exemption" }] });
  });

  it("does not calculate against an inactive category", async () => {
    mocks.category.mockResolvedValue({ id: categoryId, active: false, group: { active: true } });
    expect((await simulateTaxAssessment(input)).decision).toBe("NO_MATCH");
    expect(mocks.rules).not.toHaveBeenCalled();
  });

  it("does not apply a Rwanda-only rule to a foreign registration", async () => {
    mocks.rules.mockResolvedValue([{ ...baseRule, registrationCountryScope: "LOCAL" }]);
    expect((await simulateTaxAssessment({ ...input, registrationCountry: "KE" })).decision).toBe("NO_MATCH");
  });

  it("matches entry and exit directions separately", async () => {
    expect((await simulateTaxAssessment({ ...input, movementDirection: "EXIT" })).decision).toBe("NO_MATCH");
    expect(mocks.rules).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ effectiveFrom: { lte: new Date("2026-12-11T00:00:00.000Z") } }) }));
  });

  it("returns missing information when a matching rule requires vehicle weight", async () => {
    mocks.rules.mockResolvedValue([{ ...baseRule, minimumGrossWeight: new Prisma.Decimal("2.5") }]);
    expect((await simulateTaxAssessment(input)).decision).toBe("MISSING_INFORMATION");
    expect((await simulateTaxAssessment({ ...input, grossWeight: "2.0" })).decision).toBe("NO_MATCH");
  });

  it("validates simulation input before the service is called", () => {
    expect(taxSimulationSchema.safeParse(input).success).toBe(true);
    expect(taxSimulationSchema.safeParse({ ...input, registrationCountry: "RWA" }).success).toBe(false);
  });

  it("stores an exact immutable assessment snapshot and returns it for an idempotent retry", async () => {
    const saved = await createTaxAssessmentSnapshot({ ...input, operationKey: "operation-1", idempotencyKey: "request-1", actorUserId: "operator-1" });
    expect(saved.decision).toBe("APPLICABLE");
    expect(mocks.assessmentCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ currencyTotals: { RWF: "1250.25" }, lines: { create: [expect.objectContaining({ amount: new Prisma.Decimal("1250.25"), ruleSnapshot: expect.objectContaining({ version: 1 }) })] } }) }));
    mocks.assessmentFind.mockResolvedValue(saved);
    expect(await createTaxAssessmentSnapshot({ ...input, operationKey: "operation-1", idempotencyKey: "request-1", actorUserId: "operator-1" })).toBe(saved);
    expect(mocks.assessmentCreate).toHaveBeenCalledTimes(1);
  });

  it("rejects a second assessment request for the same operation with another key", async () => {
    mocks.assessmentFind.mockResolvedValue({ id: "existing", operationKey: "operation-1", idempotencyKey: "original", lines: [] });
    await expect(createTaxAssessmentSnapshot({ ...input, operationKey: "operation-1", idempotencyKey: "another", actorUserId: "operator-1" })).rejects.toMatchObject({ code: "ASSESSMENT_ALREADY_EXISTS" });
    expect(mocks.assessmentCreate).not.toHaveBeenCalled();
  });
});
