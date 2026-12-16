import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import type { TaxSimulationInput } from "@/modules/tax-rules/schema";

type Rule = {
  id: string; amount: Prisma.Decimal; currency: string; effectiveFrom: Date; effectiveTo: Date | null;
  deactivatedAt: Date | null; registrationCountryScope: "LOCAL" | "FOREIGN" | "ALL" | null;
  includedCountries: Prisma.JsonValue | null; excludedCountries: Prisma.JsonValue | null;
  movementDirection: "ENTRY" | "EXIT" | "BOTH" | "NOT_APPLICABLE" | null;
  minimumGrossWeight: Prisma.Decimal | null; maximumGrossWeight: Prisma.Decimal | null;
  minimumAxleCount: number | null; maximumAxleCount: number | null; vehicleUsage: string | null;
  trailerConfiguration: string | null; calculationMethod: string; chargingFrequency: string;
  version: number; approvedAt: Date | null; legalReference: string | null;
  identity: { code: string; name: string; taxType: { id: string; code: string; name: string; allowStacking: boolean; active: boolean } } | null;
  currencyRecord: { active: boolean; decimalPlaces: number } | null;
};
type Exemption = {
  id: string; name: string; registrationCountryScope: "LOCAL" | "FOREIGN" | "ALL";
  includedCountries: Prisma.JsonValue | null; excludedCountries: Prisma.JsonValue | null;
  effectiveFrom: Date; effectiveTo: Date | null;
  applicableTaxTypes: Array<{ taxTypeId: string }>;
};

export type TaxSimulationResult = {
  decision: "APPLICABLE" | "EXEMPT" | "NO_MATCH" | "MISSING_INFORMATION" | "CONFLICT";
  message: string;
  currency: string | null;
  total: string | null;
  lines: Array<{ ruleId: string; ruleCode: string; ruleName: string; version: number; taxType: string; amount: string; currency: string; exemptedBy?: string; snapshot: Record<string, unknown> }>;
};

export async function simulateTaxAssessment(input: TaxSimulationInput): Promise<TaxSimulationResult> {
  const category = await prisma.vehicleCategory.findUnique({
    where: { id: input.categoryId },
    select: { id: true, active: true, group: { select: { active: true } } },
  });
  if (!category || !category.active || !category.group.active) {
    return { decision: "NO_MATCH", message: "The selected vehicle category or group is inactive.", currency: null, total: null, lines: [] };
  }
  const at = new Date(`${input.assessmentDate}T00:00:00.000Z`);
  const [rules, exemptions] = await Promise.all([
    prisma.taxRule.findMany({
      where: { categoryId: input.categoryId, status: { in: ["APPROVED", "INACTIVE"] }, approvedAt: { not: null }, effectiveFrom: { lte: at }, AND: [{ OR: [{ effectiveTo: null }, { effectiveTo: { gte: at } }] }, { OR: [{ deactivatedAt: null }, { deactivatedAt: { gt: at } }] }] },
      include: { identity: { include: { taxType: { select: { id: true, code: true, name: true, allowStacking: true, active: true } } } }, currencyRecord: { select: { active: true, decimalPlaces: true } } },
    }),
    prisma.taxExemption.findMany({
      where: { status: { in: ["APPROVED", "INACTIVE"] }, approvedAt: { not: null }, effectiveFrom: { lte: at }, AND: [{ OR: [{ effectiveTo: null }, { effectiveTo: { gte: at } }] }, { OR: [{ deactivatedAt: null }, { deactivatedAt: { gt: at } }] }] },
      include: { applicableTaxTypes: { select: { taxTypeId: true } } },
    }),
  ]);
  const eligible = (rules as Rule[]).filter((rule) => rule.currencyRecord?.active && rule.identity?.taxType.active && matches(rule, input));
  if (!eligible.length) return { decision: "NO_MATCH", message: "No approved rule matches these vehicle and movement details for this date.", currency: null, total: null, lines: [] };
  if (!hasRequiredVehicleData(eligible, input)) return { decision: "MISSING_INFORMATION", message: "Enter the vehicle details required by matching rule conditions before calculating.", currency: null, total: null, lines: [] };
  const selected = input.currency ? eligible.filter((rule) => rule.currency === input.currency) : eligible;
  if (!selected.length) return { decision: "NO_MATCH", message: "No matching approved rule is configured for the selected currency.", currency: input.currency ?? null, total: null, lines: [] };
  if (selected.some((rule) => !rule.currencyRecord || rule.amount.decimalPlaces() > rule.currencyRecord.decimalPlaces)) return { decision: "CONFLICT", message: "A matching approved rule exceeds its configured currency precision and requires administrator review.", currency: null, total: null, lines: [] };
  const currencies = new Set(selected.map((rule) => rule.currency));
  if (currencies.size !== 1) return { decision: "CONFLICT", message: "Matching rules use different currencies. Refine the simulation; no combined total is shown.", currency: null, total: null, lines: [] };
  const typeCounts = new Map<string, number>();
  for (const rule of selected) {
    const type = rule.identity?.taxType;
    if (!type) return { decision: "CONFLICT", message: "A matching rule has no configured tax type and requires administrator review.", currency: null, total: null, lines: [] };
    typeCounts.set(type.id, (typeCounts.get(type.id) ?? 0) + 1);
    if ((typeCounts.get(type.id) ?? 0) > 1 || (selected.length > 1 && !type.allowStacking)) {
      return { decision: "CONFLICT", message: "Multiple matching rules cannot safely be combined under the configured tax type stacking settings.", currency: null, total: null, lines: [] };
    }
  }
  const lines = selected.map((rule) => {
    const type = rule.identity!.taxType;
    const exemption = (exemptions as Exemption[]).find((candidate) => candidate.applicableTaxTypes.some((entry) => entry.taxTypeId === type.id) && matchesCountry(candidate, input.registrationCountry));
    return {
      ruleId: rule.id, ruleCode: rule.identity!.code, ruleName: rule.identity!.name, version: rule.version,
      taxType: type.name, amount: exemption ? "0" : rule.amount.toString(), currency: rule.currency,
      ...(exemption ? { exemptedBy: exemption.name } : {}),
      snapshot: { categoryId: input.categoryId, ruleCode: rule.identity!.code, ruleName: rule.identity!.name, version: rule.version, taxTypeCode: type.code, taxType: type.name, amount: exemption ? "0" : rule.amount.toString(), currency: rule.currency, effectiveFrom: dateOnly(rule.effectiveFrom), effectiveTo: rule.effectiveTo ? dateOnly(rule.effectiveTo) : null, approvedAt: rule.approvedAt?.toISOString() ?? null, legalReference: rule.legalReference, exemption: exemption ? { id: exemption.id, name: exemption.name } : null },
    };
  });
  if (lines.some((line) => line.exemptedBy)) return { decision: "EXEMPT", message: "At least one matching tax type has an approved exemption. This is a simulation only.", currency: selected[0].currency, total: sumAmounts(lines), lines };
  return { decision: "APPLICABLE", message: "Approved matching rules were found. This simulation is not a persisted assessment or legal clearance.", currency: selected[0].currency, total: sumAmounts(lines), lines };
}

function matches(rule: Rule, input: TaxSimulationInput) {
  if (!rule.identity || !matchesCountry(rule, input.registrationCountry)) return false;
  if (rule.movementDirection && rule.movementDirection !== "BOTH" && rule.movementDirection !== input.movementDirection) return false;
  if (input.currency && rule.currency !== input.currency) return false;
  if (rule.minimumGrossWeight && input.grossWeight !== undefined && input.grossWeight !== "" && new Prisma.Decimal(input.grossWeight).lessThan(rule.minimumGrossWeight)) return false;
  if (rule.maximumGrossWeight && input.grossWeight !== undefined && input.grossWeight !== "" && new Prisma.Decimal(input.grossWeight).greaterThan(rule.maximumGrossWeight)) return false;
  if (rule.minimumAxleCount && input.axleCount != null && input.axleCount < rule.minimumAxleCount) return false;
  if (rule.maximumAxleCount && input.axleCount != null && input.axleCount > rule.maximumAxleCount) return false;
  if (rule.vehicleUsage && rule.vehicleUsage.toLowerCase() !== input.vehicleUsage?.toLowerCase()) return false;
  if (rule.trailerConfiguration && rule.trailerConfiguration.toLowerCase() !== input.trailerConfiguration?.toLowerCase()) return false;
  return rule.calculationMethod === "FIXED" && rule.chargingFrequency === "PER_CROSSING";
}

function matchesCountry(item: Pick<Rule, "registrationCountryScope" | "includedCountries" | "excludedCountries"> | Pick<Exemption, "registrationCountryScope" | "includedCountries" | "excludedCountries">, country: string) {
  const scope = item.registrationCountryScope ?? "ALL";
  if (scope === "LOCAL" && country !== "RW") return false;
  if (scope === "FOREIGN" && country === "RW") return false;
  const included = jsonStrings(item.includedCountries);
  const excluded = jsonStrings(item.excludedCountries);
  if (included.length && !included.includes(country)) return false;
  return !excluded.includes(country);
}

function jsonStrings(value: Prisma.JsonValue | null) { return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []; }
function hasRequiredVehicleData(rules: Rule[], input: TaxSimulationInput) {
  return rules.every((rule) => (!rule.minimumGrossWeight && !rule.maximumGrossWeight || input.grossWeight !== undefined && input.grossWeight !== "")
    && (!rule.minimumAxleCount && !rule.maximumAxleCount || input.axleCount != null)
    && (!rule.vehicleUsage || Boolean(input.vehicleUsage)) && (!rule.trailerConfiguration || Boolean(input.trailerConfiguration)));
}
function sumAmounts(lines: TaxSimulationResult["lines"]) {
  return lines.reduce((total, line) => total.plus(line.amount), new Prisma.Decimal(0)).toString();
}

/** Persist an immutable assessment snapshot for a future server-authorized operation workflow. */
export async function createTaxAssessmentSnapshot(input: TaxSimulationInput & { operationKey: string; operationId?: string; idempotencyKey: string; actorUserId: string }) {
  if (!/^[A-Za-z0-9:_-]{1,100}$/.test(input.operationKey) || !/^[A-Za-z0-9:_-]{1,100}$/.test(input.idempotencyKey)) {
    throw Object.assign(new Error("Operation and idempotency keys must be 1–100 safe characters."), { code: "INVALID_IDEMPOTENCY_KEY" });
  }
  const existing = await prisma.taxAssessment.findUnique({ where: { operationKey: input.operationKey }, include: { lines: true } });
  if (existing) {
    if (existing.idempotencyKey === input.idempotencyKey) return existing;
    throw Object.assign(new Error("This operation already has a tax assessment."), { code: "ASSESSMENT_ALREADY_EXISTS" });
  }
  const result = await simulateTaxAssessment(input);
  const totals = result.currency && result.total !== null ? { [result.currency]: result.total } : {};
  try {
    return await prisma.$transaction(async (tx) => {
      const assessment = await tx.taxAssessment.create({
        data: {
          operationKey: input.operationKey,
          ...(input.operationId ? { operationId: input.operationId } : {}),
          idempotencyKey: input.idempotencyKey,
          decision: result.decision,
          currencyTotals: totals,
          snapshot: { input: { categoryId: input.categoryId, registrationCountry: input.registrationCountry, movementDirection: input.movementDirection, assessmentDate: input.assessmentDate, grossWeight: input.grossWeight ?? null, axleCount: input.axleCount ?? null, vehicleUsage: input.vehicleUsage ?? null, trailerConfiguration: input.trailerConfiguration ?? null, currency: input.currency ?? null }, result: { decision: result.decision, message: result.message, lines: result.lines } } as Prisma.InputJsonValue,
          lines: { create: result.lines.map((line) => ({ taxRuleId: line.ruleId, taxTypeCode: line.snapshot.taxTypeCode as string, currency: line.currency, amount: new Prisma.Decimal(line.amount), ruleSnapshot: line.snapshot as Prisma.InputJsonValue })) },
        },
        include: { lines: true },
      });
      await tx.auditLog.create({ data: { actorUserId: input.actorUserId, targetId: assessment.id, action: "TAX_ASSESSMENT_SNAPSHOT_CREATED", targetType: "TAX_ASSESSMENT", summary: "Persisted an immutable tax calculation snapshot." } });
      return assessment;
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      const repeated = await prisma.taxAssessment.findUnique({ where: { operationKey: input.operationKey }, include: { lines: true } });
      if (repeated?.idempotencyKey === input.idempotencyKey) return repeated;
      throw Object.assign(new Error("This operation already has a tax assessment."), { code: "ASSESSMENT_ALREADY_EXISTS" });
    }
    throw error;
  }
}

export async function reassessNoMatchSnapshot(input: TaxSimulationInput & { assessmentId: string; operationId: string; borderPostId: string; operationKey: string; idempotencyKey: string; actorUserId: string }) {
  if (!/^[A-Za-z0-9:_-]{1,100}$/.test(input.operationKey) || !/^[A-Za-z0-9:_-]{1,100}$/.test(input.idempotencyKey)) {
    throw Object.assign(new Error("Operation and idempotency keys must be 1–100 safe characters."), { code: "INVALID_IDEMPOTENCY_KEY" });
  }

  const result = await simulateTaxAssessment(input);
  const totals = result.currency && result.total !== null ? { [result.currency]: result.total } : {};
  const snapshot = {
    input: {
      categoryId: input.categoryId,
      registrationCountry: input.registrationCountry,
      movementDirection: input.movementDirection,
      assessmentDate: input.assessmentDate,
      grossWeight: input.grossWeight ?? null,
      axleCount: input.axleCount ?? null,
      vehicleUsage: input.vehicleUsage ?? null,
      trailerConfiguration: input.trailerConfiguration ?? null,
      currency: input.currency ?? null,
    },
    result: { decision: result.decision, message: result.message, lines: result.lines },
  } as Prisma.InputJsonValue;

  return prisma.$transaction(async (tx) => {
    const current = await tx.taxAssessment.findUnique({
      where: { id: input.assessmentId },
      include: { lines: true, paymentAttempts: { select: { id: true } }, receipts: { select: { id: true } }, operation: { select: { id: true, borderPostId: true, status: true } } },
    });
    if (!current || current.operationId !== input.operationId || current.operationKey !== input.operationKey || current.operation?.borderPostId !== input.borderPostId) {
      throw Object.assign(new Error("The saved assessment could not be found for this operation."), { code: "ASSESSMENT_NOT_FOUND" });
    }
    if (current.idempotencyKey === input.idempotencyKey) return current;
    if (current.operation?.status !== "UNDER_REVIEW") {
      throw Object.assign(new Error("This operation is no longer waiting for assessment review."), { code: "ASSESSMENT_RETRY_NOT_ALLOWED" });
    }
    if (current.decision !== "NO_MATCH" || current.lines.length || current.paymentAttempts.length || current.receipts.length) {
      throw Object.assign(new Error("Only an unpaid NO MATCH assessment can be retried."), { code: "ASSESSMENT_RETRY_NOT_ALLOWED" });
    }

    const revision = await tx.taxAssessmentRevision.count({ where: { assessmentId: current.id } }) + 1;
    await tx.taxAssessmentRevision.create({
      data: {
        assessmentId: current.id,
        revision,
        decision: current.decision,
        idempotencyKey: current.idempotencyKey,
        currencyTotals: current.currencyTotals as Prisma.InputJsonValue,
        snapshot: current.snapshot as Prisma.InputJsonValue,
        createdAt: current.createdAt,
      },
    });

    const assessment = await tx.taxAssessment.update({
      where: { id: current.id },
      data: {
        decision: result.decision,
        idempotencyKey: input.idempotencyKey,
        currencyTotals: totals,
        snapshot,
        createdAt: new Date(),
        lines: { create: result.lines.map((line) => ({ taxRuleId: line.ruleId, taxTypeCode: line.snapshot.taxTypeCode as string, currency: line.currency, amount: new Prisma.Decimal(line.amount), ruleSnapshot: line.snapshot as Prisma.InputJsonValue })) },
      },
      include: { lines: true },
    });
    await tx.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        targetId: assessment.id,
        action: "TAX_ASSESSMENT_REASSESSED",
        targetType: "TAX_ASSESSMENT",
        summary: `Reassessed a prior NO_MATCH result as revision ${revision + 1}. The prior result is retained in assessment history.`,
      },
    });
    return assessment;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5_000, timeout: 15_000 });
}

function dateOnly(value: Date) { return value.toISOString().slice(0, 10); }
