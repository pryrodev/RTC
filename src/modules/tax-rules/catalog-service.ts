import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { generateVehicleClassificationCode } from "@/modules/categories/schema";
import { createCurrencySchema, createTaxTypeSchema, updateCurrencySchema, updateTaxTypeSchema } from "@/modules/tax-rules/schema";

function serviceError(message: string, code: string) { return Object.assign(new Error(message), { code }); }

export async function listTaxCatalogs() {
  const [taxTypes, currencies] = await Promise.all([
    prisma.taxType.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
    prisma.currency.findMany({ orderBy: [{ active: "desc" }, { code: "asc" }] }),
  ]);
  return { taxTypes, currencies };
}

export async function createTaxType(input: unknown, actorUserId: string) {
  const data = createTaxTypeSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const item = await tx.taxType.create({ data: { ...data, code: await uniqueTaxTypeCode(tx, data.name), description: data.description || null } });
    await audit(tx, actorUserId, item.id, "TAX_TYPE_CREATED", "Created a tax type configuration.");
    return item;
  });
}

async function uniqueTaxTypeCode(tx: Prisma.TransactionClient, name: string) {
  const base = generateVehicleClassificationCode(name) || "TAX_TYPE";
  let code = base;
  let suffix = 2;
  while (await tx.taxType.findUnique({ where: { code }, select: { id: true } })) {
    const tail = `_${suffix++}`;
    code = `${base.slice(0, 32 - tail.length)}${tail}`;
  }
  return code;
}

export async function updateTaxType(input: unknown, actorUserId: string) {
  const data = updateTaxTypeSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const old = await tx.taxType.findUnique({ where: { id: data.id } });
    if (!old) throw serviceError("Tax type not found.", "NOT_FOUND");
    if (data.allowStacking !== undefined && data.allowStacking !== old.allowStacking) {
      const approvedVersion = await tx.taxRule.findFirst({ where: { identity: { taxTypeId: data.id }, status: "APPROVED" }, select: { id: true } });
      if (approvedVersion) throw serviceError("Stacking authorization is locked after a tax type has approved rules.", "TAX_TYPE_POLICY_LOCKED");
    }
    const item = await tx.taxType.update({ where: { id: data.id }, data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description || null } : {}),
      ...(data.allowStacking !== undefined ? { allowStacking: data.allowStacking } : {}),
      ...(data.active !== undefined ? { active: data.active } : {}),
    } });
    await audit(tx, actorUserId, item.id, "TAX_TYPE_UPDATED", "Updated a tax type configuration.");
    return item;
  });
}

export async function createCurrency(input: unknown, actorUserId: string) {
  const data = createCurrencySchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const item = await tx.currency.create({ data });
    await audit(tx, actorUserId, item.code, "CURRENCY_CREATED", "Created a currency configuration.");
    return item;
  });
}

export async function updateCurrency(input: unknown, actorUserId: string) {
  const data = updateCurrencySchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const old = await tx.currency.findUnique({ where: { code: data.code } });
    if (!old) throw serviceError("Currency not found.", "NOT_FOUND");
    if (data.decimalPlaces !== undefined && data.decimalPlaces !== old.decimalPlaces) {
      const used = await tx.taxRule.findFirst({ where: { currencyCode: old.code }, select: { id: true } });
      if (used) throw serviceError("Currency precision cannot change after a tax rule references it.", "CURRENCY_PRECISION_LOCKED");
    }
    const item = await tx.currency.update({ where: { code: data.code }, data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.decimalPlaces !== undefined ? { decimalPlaces: data.decimalPlaces } : {}),
      ...(data.active !== undefined ? { active: data.active } : {}),
    } });
    await audit(tx, actorUserId, item.code, "CURRENCY_UPDATED", "Updated a currency configuration.");
    return item;
  });
}

async function audit(tx: Prisma.TransactionClient, actorUserId: string, targetId: string, action: string, summary: string) {
  await tx.auditLog.create({ data: { actorUserId, targetId, action, targetType: action.startsWith("CURRENCY") ? "CURRENCY" : "TAX_TYPE", summary } });
}
