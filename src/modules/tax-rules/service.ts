import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { generateVehicleClassificationCode } from "@/modules/categories/schema";
import {
  createTaxRuleSchema,
  taxRuleSearchSchema,
  updateTaxRuleSchema,
  type CreateTaxRuleInput,
  type CreateTaxRuleData,
  type TaxRuleSearch,
  type UpdateTaxRuleInput,
} from "@/modules/tax-rules/schema";

const PAGE_SIZE = 10;
const LOCAL_COUNTRY = "RW";

function serviceError(message: string, code: string) {
  return Object.assign(new Error(message), { code });
}

export async function listTaxRuleOptions() {
  const [taxTypes, currencies] = await Promise.all([
    prisma.taxType.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, code: true, name: true, allowStacking: true } }),
    prisma.currency.findMany({ where: { active: true }, orderBy: { code: "asc" }, select: { code: true, name: true, decimalPlaces: true } }),
  ]);
  return { taxTypes, currencies };
}

export async function listTaxRules(input: TaxRuleSearch) {
  const filters = taxRuleSearchSchema.parse(input);
  const where = {
    ...(filters.status === "all" ? {} : { status: filters.status }),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.groupId ? { category: { groupId: filters.groupId } } : {}),
    ...(filters.taxTypeId ? { identity: { taxTypeId: filters.taxTypeId } } : {}),
    ...(filters.registrationCountryScope ? { registrationCountryScope: filters.registrationCountryScope } : {}),
    ...(filters.movementDirection ? { movementDirection: filters.movementDirection } : {}),
    ...(filters.currency ? { currency: filters.currency } : {}),
    ...(filters.ruleIdentityId ? { ruleIdentityId: filters.ruleIdentityId } : {}),
    ...((filters.effectiveOn || filters.search) ? { AND: [
      ...(filters.effectiveOn ? [{ effectiveFrom: { lte: parseDate(filters.effectiveOn) }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: parseDate(filters.effectiveOn) } }] }] : []),
      ...(filters.search ? [{ OR: [
      { movementType: { contains: filters.search } },
      { currency: { contains: filters.search.toUpperCase() } },
      { identity: { name: { contains: filters.search } } },
      { identity: { code: { contains: filters.search.toUpperCase() } } },
      { identity: { taxType: { name: { contains: filters.search } } } },
      { category: { name: { contains: filters.search } } },
      { category: { code: { contains: filters.search.toUpperCase() } } },
      ] }] : []),
    ] } : {}),
  };
  const [items, total, draftCount, approvedCount, inactiveCount, categories, options] = await Promise.all([
    prisma.taxRule.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { version: "desc" }],
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        identity: { include: { taxType: { select: { id: true, code: true, name: true, allowStacking: true } } } },
        category: { select: { id: true, code: true, name: true, active: true, groupId: true, group: { select: { id: true, name: true, active: true } } } },
        approvedBy: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
        legalReferenceVerifiedBy: { select: { id: true, name: true } },
      },
    }),
    prisma.taxRule.count({ where }),
    prisma.taxRule.count({ where: { status: "DRAFT" } }),
    prisma.taxRule.count({ where: { status: "APPROVED" } }),
    prisma.taxRule.count({ where: { status: "INACTIVE" } }),
    prisma.vehicleCategory.findMany({
      select: { id: true, code: true, name: true, active: true, groupId: true, group: { select: { id: true, name: true, active: true } } },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    }),
    listTaxRuleOptions(),
  ]);

  return {
    items: items.map(serializeRule),
    categories,
    ...options,
    total,
    summary: { total: draftCount + approvedCount + inactiveCount, draft: draftCount, approved: approvedCount, inactive: inactiveCount },
    page: filters.page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function createDraftTaxRule(input: CreateTaxRuleInput, actorUserId: string) {
  const data = createTaxRuleSchema.parse(input);
  return prisma.$transaction(async (transaction) => {
    const category = await transaction.vehicleCategory.findUnique({ where: { id: data.categoryId }, select: { id: true, active: true, group: { select: { active: true } } } });
    if (!category) throw serviceError("Choose an existing vehicle category.", "CATEGORY_NOT_FOUND");
    if (!category.active || !category.group.active) throw serviceError("New tax rules require an active vehicle category and group.", "CATEGORY_INACTIVE");
    const taxType = await transaction.taxType.findUnique({ where: { id: data.taxTypeId }, select: { id: true, active: true } });
    if (!taxType?.active) throw serviceError("Choose an active tax type.", "TAX_TYPE_INACTIVE");
    const currency = await getActiveCurrency(transaction, data.currency);
    validateAmountPrecision(data.amount, currency.decimalPlaces);

    let identityId = data.ruleIdentityId;
    if (identityId) {
      const identity = await transaction.taxRuleIdentity.findUnique({ where: { id: identityId }, select: { id: true, taxTypeId: true } });
      if (!identity) throw serviceError("The tax rule identity could not be found.", "NOT_FOUND");
      if (identity.taxTypeId !== data.taxTypeId) throw serviceError("A version must retain its original tax type.", "TAX_TYPE_IMMUTABLE");
    } else {
      const identity = await transaction.taxRuleIdentity.create({
        data: {
          code: await uniqueIdentityCode(transaction, data.name),
          name: data.name,
          description: data.description || null,
          taxTypeId: data.taxTypeId,
          createdById: actorUserId,
        },
      });
      identityId = identity.id;
      await writeAudit(transaction, actorUserId, identity.id, "TAX_RULE_CREATED", "Created a tax rule identity.");
    }

    const latest = await transaction.taxRule.findFirst({ where: { ruleIdentityId: identityId }, orderBy: { version: "desc" }, select: { version: true } });
    const rule = await transaction.taxRule.create({
      data: ruleData(data, identityId, (latest?.version ?? 0) + 1, actorUserId),
    });
    await writeAudit(transaction, actorUserId, rule.id, "TAX_RULE_DRAFT_CREATED", "Created a draft tax rule version.");
    return serializeRule(rule);
  }, { isolationLevel: "Serializable" });
}

async function uniqueIdentityCode(transaction: Prisma.TransactionClient, name: string) {
  const base = generateVehicleClassificationCode(name) || "TAX_RULE";
  let code = base;
  let suffix = 2;
  while (await transaction.taxRuleIdentity.findUnique({ where: { code }, select: { id: true } })) {
    const tail = `_${suffix++}`;
    code = `${base.slice(0, 32 - tail.length)}${tail}`;
  }
  return code;
}

export async function updateDraftTaxRule(input: UpdateTaxRuleInput, actorUserId: string) {
  const data = updateTaxRuleSchema.parse(input);
  return prisma.$transaction(async (transaction) => {
    const previous = await transaction.taxRule.findUnique({ where: { id: data.id }, include: { identity: true } });
    if (!previous) throw serviceError("Tax rule not found.", "NOT_FOUND");
    if (previous.status !== "DRAFT" || !previous.ruleIdentityId || !previous.identity) throw serviceError("Only draft tax rule versions can be edited.", "RULE_NOT_DRAFT");
    if (previous.identity.taxTypeId !== data.taxTypeId) throw serviceError("A version must retain its original tax type.", "TAX_TYPE_IMMUTABLE");
    const category = await transaction.vehicleCategory.findUnique({ where: { id: data.categoryId }, select: { id: true, active: true, group: { select: { active: true } } } });
    if (!category) throw serviceError("Choose an existing vehicle category.", "CATEGORY_NOT_FOUND");
    if (!category.active || !category.group.active) throw serviceError("Draft rules require an active vehicle category and group.", "CATEGORY_INACTIVE");
    const currency = await getActiveCurrency(transaction, data.currency);
    validateAmountPrecision(data.amount, currency.decimalPlaces);
    const updated = await transaction.taxRule.update({ where: { id: data.id }, data: ruleData(data, previous.ruleIdentityId, previous.version) });
    await writeAudit(transaction, actorUserId, updated.id, "TAX_RULE_DRAFT_UPDATED", "Updated a draft tax rule version.");
    return serializeRule(updated);
  });
}

export async function approveTaxRule(id: string, actorUserId: string, approvalReason: string, legalReferenceVerified: boolean) {
  return prisma.$transaction(async (transaction) => {
    const rule = await transaction.taxRule.findUnique({
      where: { id },
      include: {
        identity: { include: { taxType: true } },
        category: { select: { active: true, group: { select: { active: true } } } },
      },
    });
    if (!rule) throw serviceError("Tax rule not found.", "NOT_FOUND");
    if (rule.status !== "DRAFT" || !rule.identity) throw serviceError("Only draft tax rule versions can be approved.", "RULE_NOT_DRAFT");
    if (rule.createdById === actorUserId || rule.identity.createdById === actorUserId) throw serviceError("The rule creator cannot approve their own rule.", "SELF_APPROVAL");
    if (!rule.category.active || !rule.category.group.active) throw serviceError("Only active vehicle categories can receive approved rules.", "CATEGORY_INACTIVE");
    if (!rule.legalReference?.trim() || !legalReferenceVerified) throw serviceError("A legal reference must be recorded and verified before approval.", "LEGAL_REFERENCE_REQUIRED");
    if (!rule.currencyCode) throw serviceError("Configure this rule with an active currency before approval.", "CURRENCY_NOT_CONFIGURED");

    const candidates = await transaction.taxRule.findMany({
      where: { categoryId: rule.categoryId, status: "APPROVED", currency: rule.currency },
      include: { identity: { include: { taxType: true } } },
    });
    const overlaps = candidates.filter((existing) => rulesOverlap(rule, existing));
    const conflicting = overlaps.filter((existing) => {
      if (existing.ruleIdentityId === rule.ruleIdentityId) return false;
      return existing.identity?.taxTypeId === rule.identity?.taxTypeId
        || !existing.identity?.taxType.allowStacking
        || !rule.identity?.taxType.allowStacking;
    });
    if (conflicting.length) throw serviceError("This rule conflicts with an approved rule for the same eligibility conditions and period.", "RULE_CONFLICT");

    const replacementIds = overlaps.filter((existing) => existing.ruleIdentityId === rule.ruleIdentityId).map((existing) => existing.id);
    for (const replacementId of replacementIds) {
      await transaction.taxRule.update({ where: { id: replacementId }, data: {
        status: "INACTIVE",
        deactivatedAt: parseDate(toDateInput(rule.effectiveFrom)),
        deactivationReason: `Replaced by approved version ${rule.version}. ${approvalReason}`,
      } });
      await writeAudit(transaction, actorUserId, replacementId, "TAX_RULE_REPLACED", "Superseded an approved tax rule version.");
    }

    const approved = await transaction.taxRule.update({
      where: { id },
      data: {
        status: "APPROVED",
        approvedById: actorUserId,
        approvedAt: new Date(),
        approvalReason,
        legalReferenceVerifiedAt: new Date(),
        legalReferenceVerifiedById: actorUserId,
      },
    });
    await writeAudit(transaction, actorUserId, id, replacementIds.length ? "TAX_RULE_APPROVED_REPLACEMENT" : "TAX_RULE_APPROVED", "Approved a tax rule version.");
    return serializeRule(approved);
  }, { isolationLevel: "Serializable" });
}

export async function deactivateTaxRule(id: string, actorUserId: string, deactivationReason: string) {
  return prisma.$transaction(async (transaction) => {
    const existing = await transaction.taxRule.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!existing) throw serviceError("Tax rule not found.", "NOT_FOUND");
    if (existing.status === "INACTIVE") return { unchanged: true };
    const rule = await transaction.taxRule.update({ where: { id }, data: { status: "INACTIVE", deactivatedAt: new Date(), deactivationReason } });
    await writeAudit(transaction, actorUserId, id, "TAX_RULE_DEACTIVATED", "Deactivated a tax rule version.");
    return serializeRule(rule);
  });
}

function ruleData(data: CreateTaxRuleData, identityId: string, version: number, createdById?: string): Prisma.TaxRuleUncheckedCreateInput {
  return {
    ruleIdentityId: identityId,
    categoryId: data.categoryId,
    movementType: data.movementDirection,
    version,
    currency: data.currency,
    currencyCode: data.currency,
    amount: new Prisma.Decimal(data.amount),
    registrationCountryScope: data.registrationCountryScope,
    includedCountries: data.includedCountries as Prisma.InputJsonValue,
    excludedCountries: data.excludedCountries as Prisma.InputJsonValue,
    movementDirection: data.movementDirection,
    chargingFrequency: "PER_CROSSING",
    calculationMethod: "FIXED",
    minimumGrossWeight: decimalOrNull(data.minimumGrossWeight),
    maximumGrossWeight: decimalOrNull(data.maximumGrossWeight),
    minimumAxleCount: data.minimumAxleCount ?? null,
    maximumAxleCount: data.maximumAxleCount ?? null,
    vehicleUsage: data.vehicleUsage || null,
    trailerConfiguration: data.trailerConfiguration || null,
    legalReference: data.legalReference || null,
    effectiveFrom: parseDate(data.effectiveFrom),
    effectiveTo: data.effectiveTo ? parseDate(data.effectiveTo) : null,
    ...(createdById ? { createdById } : {}),
  };
}

async function getActiveCurrency(transaction: Prisma.TransactionClient, code: string) {
  const currency = await transaction.currency.findUnique({ where: { code }, select: { code: true, decimalPlaces: true, active: true } });
  if (!currency?.active) throw serviceError("Choose a configured active currency.", "CURRENCY_INACTIVE");
  return currency;
}

function validateAmountPrecision(amount: string, decimalPlaces: number) {
  const fractionDigits = amount.split(".")[1]?.length ?? 0;
  if (fractionDigits > decimalPlaces) throw serviceError(`This currency allows up to ${decimalPlaces} fractional digits.`, "CURRENCY_PRECISION");
}

function decimalOrNull(value: string | undefined) {
  return value ? new Prisma.Decimal(value) : null;
}

function parseDate(value: string) { return new Date(`${value}T00:00:00.000Z`); }
function toDateInput(value: Date) { return value.toISOString().slice(0, 10); }

function jsonStringList(value: Prisma.JsonValue | null): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function rulesOverlap(left: { categoryId: string; registrationCountryScope: string | null; includedCountries: Prisma.JsonValue | null; excludedCountries: Prisma.JsonValue | null; movementDirection: string | null; minimumGrossWeight: Prisma.Decimal | null; maximumGrossWeight: Prisma.Decimal | null; minimumAxleCount: number | null; maximumAxleCount: number | null; vehicleUsage: string | null; trailerConfiguration: string | null; effectiveFrom: Date; effectiveTo: Date | null }, right: typeof left) {
  if (left.categoryId !== right.categoryId || !periodsOverlap(left.effectiveFrom, left.effectiveTo, right.effectiveFrom, right.effectiveTo)) return false;
  if (!countryConditionsOverlap(left, right)) return false;
  if (!directionConditionsOverlap(left.movementDirection, right.movementDirection)) return false;
  if (!numericIntervalsOverlap(left.minimumGrossWeight, left.maximumGrossWeight, right.minimumGrossWeight, right.maximumGrossWeight)) return false;
  if (!integerIntervalsOverlap(left.minimumAxleCount, left.maximumAxleCount, right.minimumAxleCount, right.maximumAxleCount)) return false;
  if (left.vehicleUsage && right.vehicleUsage && left.vehicleUsage !== right.vehicleUsage) return false;
  if (left.trailerConfiguration && right.trailerConfiguration && left.trailerConfiguration !== right.trailerConfiguration) return false;
  return true;
}

function periodsOverlap(aStart: Date, aEnd: Date | null, bStart: Date, bEnd: Date | null) {
  return (!aEnd || bStart <= aEnd) && (!bEnd || aStart <= bEnd);
}

function directionConditionsOverlap(left: string | null, right: string | null) {
  if (!left || !right || left === "BOTH" || right === "BOTH") return true;
  return left === right;
}

function countryConditionsOverlap(left: { registrationCountryScope: string | null; includedCountries: Prisma.JsonValue | null; excludedCountries: Prisma.JsonValue | null }, right: typeof left) {
  const leftScope = left.registrationCountryScope ?? "ALL";
  const rightScope = right.registrationCountryScope ?? "ALL";
  const leftIncluded = jsonStringList(left.includedCountries);
  const rightIncluded = jsonStringList(right.includedCountries);
  const candidates = leftIncluded.length && rightIncluded.length
    ? leftIncluded.filter((country) => rightIncluded.includes(country))
    : leftIncluded.length ? leftIncluded : rightIncluded.length ? rightIncluded : [];
  if (leftIncluded.length && rightIncluded.length && candidates.length === 0) return false;
  if (candidates.length) return candidates.some((country) => countryAllowed(country, leftScope, jsonStringList(left.excludedCountries)) && countryAllowed(country, rightScope, jsonStringList(right.excludedCountries)));
  if ((leftScope === "LOCAL" && rightScope === "FOREIGN") || (leftScope === "FOREIGN" && rightScope === "LOCAL")) return false;
  if (leftScope === "LOCAL") return countryAllowed(LOCAL_COUNTRY, rightScope, jsonStringList(right.excludedCountries)) && !jsonStringList(left.excludedCountries).includes(LOCAL_COUNTRY);
  if (rightScope === "LOCAL") return countryAllowed(LOCAL_COUNTRY, leftScope, jsonStringList(left.excludedCountries)) && !jsonStringList(right.excludedCountries).includes(LOCAL_COUNTRY);
  return true;
}

function countryAllowed(country: string, scope: string, excluded: string[]) {
  const inScope = scope === "ALL" || (scope === "LOCAL" && country === LOCAL_COUNTRY) || (scope === "FOREIGN" && country !== LOCAL_COUNTRY);
  return inScope && !excluded.includes(country);
}

function numericIntervalsOverlap(aMin: Prisma.Decimal | null, aMax: Prisma.Decimal | null, bMin: Prisma.Decimal | null, bMax: Prisma.Decimal | null) {
  return !(aMax && bMin && aMax.lt(bMin)) && !(bMax && aMin && bMax.lt(aMin));
}

function integerIntervalsOverlap(aMin: number | null, aMax: number | null, bMin: number | null, bMax: number | null) {
  return !(aMax !== null && bMin !== null && aMax < bMin) && !(bMax !== null && aMin !== null && bMax < aMin);
}

async function writeAudit(transaction: Prisma.TransactionClient, actorUserId: string, targetId: string, action: string, summary: string) {
  await transaction.auditLog.create({ data: { actorUserId, action, targetType: "TAX_RULE", targetId, summary } });
}

function serializeRule<T extends { amount: Prisma.Decimal; effectiveFrom: Date; effectiveTo: Date | null; createdAt: Date; updatedAt: Date }>(rule: T) {
  return {
    ...rule,
    amount: rule.amount.toString(),
    includedCountries: "includedCountries" in rule ? jsonStringList(rule.includedCountries as Prisma.JsonValue | null) : null,
    excludedCountries: "excludedCountries" in rule ? jsonStringList(rule.excludedCountries as Prisma.JsonValue | null) : null,
    minimumGrossWeight: "minimumGrossWeight" in rule && rule.minimumGrossWeight instanceof Prisma.Decimal ? rule.minimumGrossWeight.toString() : null,
    maximumGrossWeight: "maximumGrossWeight" in rule && rule.maximumGrossWeight instanceof Prisma.Decimal ? rule.maximumGrossWeight.toString() : null,
    effectiveFrom: toDateInput(rule.effectiveFrom),
    effectiveTo: rule.effectiveTo ? toDateInput(rule.effectiveTo) : null,
    approvedAt: "approvedAt" in rule && rule.approvedAt instanceof Date ? rule.approvedAt.toISOString() : null,
    legalReferenceVerifiedAt: "legalReferenceVerifiedAt" in rule && rule.legalReferenceVerifiedAt instanceof Date ? rule.legalReferenceVerifiedAt.toISOString() : null,
    deactivatedAt: "deactivatedAt" in rule && rule.deactivatedAt instanceof Date ? rule.deactivatedAt.toISOString() : null,
    createdAt: rule.createdAt.toISOString(),
    updatedAt: rule.updatedAt.toISOString(),
  };
}
