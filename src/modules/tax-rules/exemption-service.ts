import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { generateVehicleClassificationCode } from "@/modules/categories/schema";
import {
  createTaxExemptionSchema,
  taxExemptionSearchSchema,
  updateTaxExemptionSchema,
  type CreateTaxExemptionInput,
  type TaxExemptionSearch,
} from "@/modules/tax-rules/schema";

const PAGE_SIZE = 10;
function serviceError(message: string, code: string) { return Object.assign(new Error(message), { code }); }

export async function listTaxExemptions(input: TaxExemptionSearch) {
  const filters = taxExemptionSearchSchema.parse(input);
  const where = {
    ...(filters.status === "all" ? {} : { status: filters.status }),
    ...(filters.registrationCountryScope ? { registrationCountryScope: filters.registrationCountryScope } : {}),
    ...(filters.taxTypeId ? { applicableTaxTypes: { some: { taxTypeId: filters.taxTypeId } } } : {}),
    ...((filters.effectiveOn || filters.search) ? { AND: [
      ...(filters.effectiveOn ? [{ effectiveFrom: { lte: parseDate(filters.effectiveOn) }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: parseDate(filters.effectiveOn) } }] }] : []),
      ...(filters.search ? [{ OR: [
      { name: { contains: filters.search } },
      { code: { contains: filters.search.toUpperCase() } },
      { legalReference: { contains: filters.search } },
      ] }] : []),
    ] } : {}),
  };
  const [items, total, draft, approved, inactive] = await Promise.all([
    prisma.taxExemption.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { name: "asc" }],
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        applicableTaxTypes: { include: { taxType: { select: { id: true, code: true, name: true } } } },
        createdBy: { select: { id: true, name: true } },
        approvedBy: { select: { id: true, name: true } },
        legalReferenceVerifiedBy: { select: { id: true, name: true } },
      },
    }),
    prisma.taxExemption.count({ where }),
    prisma.taxExemption.count({ where: { status: "DRAFT" } }),
    prisma.taxExemption.count({ where: { status: "APPROVED" } }),
    prisma.taxExemption.count({ where: { status: "INACTIVE" } }),
  ]);
  return {
    items: items.map(serializeExemption),
    total,
    summary: { total: draft + approved + inactive, draft, approved, inactive },
    page: filters.page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function createDraftTaxExemption(input: CreateTaxExemptionInput, actorUserId: string) {
  const data = createTaxExemptionSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const types = await tx.taxType.findMany({ where: { id: { in: data.taxTypeIds }, active: true }, select: { id: true } });
    if (types.length !== data.taxTypeIds.length) throw serviceError("Select only configured active tax types.", "TAX_TYPE_INACTIVE");
    const item = await tx.taxExemption.create({ data: {
      code: await uniqueExemptionCode(tx, data.name),
      name: data.name,
      description: data.description || null,
      registrationCountryScope: data.registrationCountryScope,
      includedCountries: data.includedCountries as Prisma.InputJsonValue,
      excludedCountries: data.excludedCountries as Prisma.InputJsonValue,
      reason: data.reason,
      legalReference: data.legalReference || null,
      supportingEvidenceReference: data.supportingEvidenceReference || null,
      effectiveFrom: parseDate(data.effectiveFrom),
      effectiveTo: data.effectiveTo ? parseDate(data.effectiveTo) : null,
      createdById: actorUserId,
      applicableTaxTypes: { create: data.taxTypeIds.map((taxTypeId) => ({ taxTypeId })) },
    } });
    await audit(tx, actorUserId, item.id, "TAX_EXEMPTION_DRAFT_CREATED", "Created a draft tax exemption.");
    return serializeExemption(item);
  });
}

export async function updateDraftTaxExemption(input: CreateTaxExemptionInput & { id: string }, actorUserId: string) {
  const data = updateTaxExemptionSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const old = await tx.taxExemption.findUnique({ where: { id: data.id }, select: { id: true, status: true } });
    if (!old) throw serviceError("Tax exemption not found.", "NOT_FOUND");
    if (old.status !== "DRAFT") throw serviceError("Only draft exemptions can be edited.", "EXEMPTION_NOT_DRAFT");
    const types = await tx.taxType.findMany({ where: { id: { in: data.taxTypeIds }, active: true }, select: { id: true } });
    if (types.length !== data.taxTypeIds.length) throw serviceError("Select only configured active tax types.", "TAX_TYPE_INACTIVE");
    const item = await tx.taxExemption.update({ where: { id: data.id }, data: {
      name: data.name,
      description: data.description || null,
      registrationCountryScope: data.registrationCountryScope,
      includedCountries: data.includedCountries as Prisma.InputJsonValue,
      excludedCountries: data.excludedCountries as Prisma.InputJsonValue,
      reason: data.reason,
      legalReference: data.legalReference || null,
      supportingEvidenceReference: data.supportingEvidenceReference || null,
      effectiveFrom: parseDate(data.effectiveFrom),
      effectiveTo: data.effectiveTo ? parseDate(data.effectiveTo) : null,
      applicableTaxTypes: {
        deleteMany: {},
        create: data.taxTypeIds.map((taxTypeId) => ({ taxTypeId })),
      },
    } });
    await audit(tx, actorUserId, item.id, "TAX_EXEMPTION_DRAFT_UPDATED", "Updated a draft tax exemption.");
    return serializeExemption(item);
  });
}

export async function approveTaxExemption(id: string, actorUserId: string, approvalReason: string, legalReferenceVerified: boolean) {
  return prisma.$transaction(async (tx) => {
    const item = await tx.taxExemption.findUnique({ where: { id }, include: { applicableTaxTypes: { include: { taxType: true } } } });
    if (!item) throw serviceError("Tax exemption not found.", "NOT_FOUND");
    if (item.status !== "DRAFT") throw serviceError("Only draft exemptions can be approved.", "EXEMPTION_NOT_DRAFT");
    if (item.createdById === actorUserId) throw serviceError("The exemption creator cannot approve their own exemption.", "SELF_APPROVAL");
    if (!item.legalReference?.trim() || !legalReferenceVerified) throw serviceError("A legal reference must be recorded and verified before approval.", "LEGAL_REFERENCE_REQUIRED");
    const updated = await tx.taxExemption.update({ where: { id }, data: {
      status: "APPROVED",
      approvedById: actorUserId,
      approvedAt: new Date(),
      approvalReason,
      legalReferenceVerifiedAt: new Date(),
      legalReferenceVerifiedById: actorUserId,
    } });
    await audit(tx, actorUserId, id, "TAX_EXEMPTION_APPROVED", "Approved a tax exemption.");
    return serializeExemption(updated);
  }, { isolationLevel: "Serializable" });
}

export async function deactivateTaxExemption(id: string, actorUserId: string, deactivationReason: string) {
  return prisma.$transaction(async (tx) => {
    const old = await tx.taxExemption.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!old) throw serviceError("Tax exemption not found.", "NOT_FOUND");
    if (old.status === "INACTIVE") return { unchanged: true };
    const item = await tx.taxExemption.update({ where: { id }, data: { status: "INACTIVE", deactivatedAt: new Date(), deactivationReason } });
    await audit(tx, actorUserId, id, "TAX_EXEMPTION_DEACTIVATED", "Deactivated a tax exemption.");
    return serializeExemption(item);
  });
}

async function audit(tx: Prisma.TransactionClient, actorUserId: string, targetId: string, action: string, summary: string) {
  await tx.auditLog.create({ data: { actorUserId, targetId, action, targetType: "TAX_EXEMPTION", summary } });
}

function parseDate(value: string) { return new Date(`${value}T00:00:00.000Z`); }
function dateText(value: Date) { return value.toISOString().slice(0, 10); }

function serializeExemption<T extends { effectiveFrom: Date; effectiveTo: Date | null; createdAt: Date; updatedAt: Date }>(item: T) {
  return {
    ...item,
    includedCountries: "includedCountries" in item ? jsonStringList(item.includedCountries as Prisma.JsonValue | null) : null,
    excludedCountries: "excludedCountries" in item ? jsonStringList(item.excludedCountries as Prisma.JsonValue | null) : null,
    effectiveFrom: dateText(item.effectiveFrom),
    effectiveTo: item.effectiveTo ? dateText(item.effectiveTo) : null,
    approvedAt: "approvedAt" in item && item.approvedAt instanceof Date ? item.approvedAt.toISOString() : null,
    legalReferenceVerifiedAt: "legalReferenceVerifiedAt" in item && item.legalReferenceVerifiedAt instanceof Date ? item.legalReferenceVerifiedAt.toISOString() : null,
    deactivatedAt: "deactivatedAt" in item && item.deactivatedAt instanceof Date ? item.deactivatedAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function jsonStringList(value: Prisma.JsonValue | null) { return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []; }

async function uniqueExemptionCode(tx: Prisma.TransactionClient, name: string) {
  const base = generateVehicleClassificationCode(name) || "EXEMPTION";
  let code = base;
  let suffix = 2;
  while (await tx.taxExemption.findUnique({ where: { code }, select: { id: true } })) {
    const tail = `_${suffix++}`;
    code = `${base.slice(0, 32 - tail.length)}${tail}`;
  }
  return code;
}
