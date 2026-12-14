import "server-only";

import { randomBytes } from "node:crypto";
import { Prisma, type OperationStatus, type PaymentAttemptStatus } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { createTaxAssessmentSnapshot } from "@/modules/tax-rules/calculation-service";
import {
  assessOperationSchema, createOperationSchema, operationSearchSchema, operationStatusSchema,
  registerOperatorVehicleSchema, verifyVehicleSchema,
  type AssessOperationInput, type OperationSearch,
} from "@/modules/operations/schema";
import { operatorVehicleSearchSchema } from "@/modules/operations/schema";
import { canTransitionOperation } from "@/modules/operations/state-machine";
import { verifyOcrReceipt } from "@/modules/ocr/receipt";

const PAGE_SIZE = 20;
function serviceError(message: string, code: string) { return Object.assign(new Error(message), { code }); }
function dateStart(date: string) { return new Date(`${date}T00:00:00.000Z`); }
function dateEndExclusive(date: string) { const value = dateStart(date); value.setUTCDate(value.getUTCDate() + 1); return value; }
function safeJsonRecord(value: Prisma.JsonValue | null) { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, Prisma.JsonValue> : {}; }

function buildWhere(filters: OperationSearch): Prisma.BorderOperationWhereInput {
  const and: Prisma.BorderOperationWhereInput[] = [];
  const vehicle: Prisma.VehicleWhereInput = {
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.groupId ? { category: { groupId: filters.groupId } } : {}),
    ...(filters.registrationCountry ? { issuingCountry: filters.registrationCountry } : {}),
  };
  if (filters.search) and.push({ OR: [
    { reference: { contains: filters.search.toUpperCase() } },
    { vehicle: { normalizedPlate: { contains: filters.search.toUpperCase() } } },
    { assessment: { is: { paymentAttempts: { some: { merchantReference: { contains: filters.search } } } } } },
  ] });
  if (filters.paymentStatus === "NO_ATTEMPTS") and.push({ OR: [{ assessment: { is: null } }, { assessment: { is: { paymentAttempts: { none: {} } } } }] });
  else if (filters.paymentStatus !== "all") and.push({ assessment: { is: { paymentAttempts: { some: { status: filters.paymentStatus as PaymentAttemptStatus } } } } });
  if (filters.currency) and.push({ assessment: { is: { lines: { some: { currency: filters.currency } } } } });
  return {
    ...(filters.borderPostId ? { borderPostId: filters.borderPostId } : {}),
    ...(filters.operatorUserId ? { operatorUserId: filters.operatorUserId } : {}),
    ...(Object.keys(vehicle).length ? { vehicle } : {}),
    ...(filters.movementDirection ? { movementDirection: filters.movementDirection } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.fromDate || filters.toDate ? { createdAt: { ...(filters.fromDate ? { gte: dateStart(filters.fromDate) } : {}), ...(filters.toDate ? { lt: dateEndExclusive(filters.toDate) } : {}) } } : {}),
    ...(and.length ? { AND: and } : {}),
  };
}

const operationListInclude = {
  vehicle: { include: { category: { include: { group: true } } } },
  borderPost: { select: { id: true, code: true, name: true } },
  operator: { select: { id: true, name: true } },
  assessment: { include: { lines: { select: { amount: true, currency: true, taxTypeCode: true } }, paymentAttempts: { orderBy: { createdAt: "desc" as const }, select: { id: true, merchantReference: true, status: true, amount: true, currency: true, verifiedAt: true, createdAt: true } } } },
} satisfies Prisma.BorderOperationInclude;

export async function listOperations(input: unknown) {
  const filters = operationSearchSchema.parse(input);
  const where = buildWhere(filters);
  const orderBy: Prisma.BorderOperationOrderByWithRelationInput[] = filters.sort === "oldest"
    ? [{ createdAt: "asc" }, { id: "asc" }]
    : filters.sort === "reference" ? [{ reference: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }];
  const [items, total, entries, exits, cleared, awaitingPayment, underReview, borderPosts, operators, categories, groups, countries, currencies] = await Promise.all([
    prisma.borderOperation.findMany({ where, orderBy, skip: (filters.page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: operationListInclude }),
    prisma.borderOperation.count({ where }),
    prisma.borderOperation.count({ where: { AND: [where, { movementDirection: "ENTRY" }] } }),
    prisma.borderOperation.count({ where: { AND: [where, { movementDirection: "EXIT" }] } }),
    prisma.borderOperation.count({ where: { AND: [where, { status: "CLEARED" }] } }),
    prisma.borderOperation.count({ where: { AND: [where, { status: "AWAITING_PAYMENT" }] } }),
    prisma.borderOperation.count({ where: { AND: [where, { status: "UNDER_REVIEW" }] } }),
    prisma.borderPost.findMany({ orderBy: { name: "asc" }, select: { id: true, code: true, name: true } }),
    prisma.user.findMany({ where: { staffProfile: { is: { role: "BORDER_OPERATOR" } } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.vehicleCategory.findMany({ orderBy: { name: "asc" }, select: { id: true, code: true, name: true, groupId: true, group: { select: { name: true } } } }),
    prisma.vehicleGroup.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.vehicle.findMany({ distinct: ["issuingCountry"], orderBy: { issuingCountry: "asc" }, select: { issuingCountry: true } }),
    prisma.currency.findMany({ orderBy: { code: "asc" }, select: { code: true } }),
  ]);
  return {
    items: items.map(serializeOperationListItem),
    filters: { borderPosts, operators, categories, groups, countries: countries.map((item) => item.issuingCountry), currencies },
    total,
    summary: { total, entries, exits, cleared, awaitingPayment, underReview },
    page: filters.page, pageSize: PAGE_SIZE, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function listOperatorOperations(actorUserId: string, borderPostId: string) {
  const items = await prisma.borderOperation.findMany({
    where: { borderPostId, operatorUserId: actorUserId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50, include: operationListInclude,
  });
  return items.map(serializeOperationListItem);
}

export async function getOperation(id: string) {
  const [operation, auditHistory] = await Promise.all([prisma.borderOperation.findUnique({
    where: { id },
    include: {
      vehicle: { include: { category: { include: { group: true } } } },
      borderPost: true,
      operator: { select: { id: true, name: true, email: true } },
      device: { select: { id: true, label: true, serialNumber: true } },
      assessment: { include: { lines: true, paymentAttempts: { include: { events: { orderBy: { receivedAt: "asc" } } } }, receipts: { orderBy: { issuedAt: "desc" } } } },
      events: { include: { actor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      ocrEvidence: { include: { verifiedBy: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
    },
  }), prisma.auditLog.findMany({ where: { targetType: "BORDER_OPERATION", targetId: id }, include: { actor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } })]);
  return operation ? { ...serializeOperationDetail(operation), auditHistory: auditHistory.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })) } : null;
}

export async function createOperation(input: unknown, actorUserId: string, borderPostId: string, deviceId: string) {
  const data = createOperationSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const previous = await tx.borderOperation.findUnique({ where: { idempotencyKey: data.idempotencyKey } });
    if (previous) {
      if (previous.operatorUserId !== actorUserId || previous.borderPostId !== borderPostId || previous.vehicleId !== data.vehicleId || previous.movementDirection !== data.movementDirection) throw serviceError("This idempotency key was already used for a different operation.", "IDEMPOTENCY_CONFLICT");
      return serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id: previous.id }, include: fullOperationInclude }));
    }
    const vehicle = await tx.vehicle.findUnique({ where: { id: data.vehicleId }, include: { category: { include: { group: true } } } });
    if (!vehicle) throw serviceError("Choose a registered vehicle.", "VEHICLE_NOT_FOUND");
    if (!vehicle.category.active || !vehicle.category.group.active) throw serviceError("Inactive vehicle classifications cannot begin new operations.", "CATEGORY_INACTIVE");
    const identificationMethod = data.identification?.method ?? "MANUAL";
    const ocrReceipt = identificationMethod === "OCR"
      ? verifyOcrReceipt(data.identification?.ocrReceipt ?? "", { actorUserId, deviceId })
      : null;
    const reference = createOperationReference();
    const operation = await tx.borderOperation.create({ data: {
      reference, idempotencyKey: data.idempotencyKey, movementDirection: data.movementDirection,
      identificationMethod,
      vehicleId: vehicle.id, borderPostId, operatorUserId: actorUserId, deviceId,
      events: { create: { actorUserId, eventType: "OPERATION_INITIATED", toStatus: "INITIATED", summary: "Started a border operation." } },
    } });
    if (ocrReceipt) {
      const confirmedPlate = data.identification?.confirmedPlate ?? vehicle.normalizedPlate;
      await tx.vehicleOcrEvidence.create({ data: {
        receiptId: ocrReceipt.id, operationId: operation.id, provider: ocrReceipt.provider, model: ocrReceipt.model,
        recognizedPlate: ocrReceipt.recognizedPlate, confidence: ocrReceipt.confidence === undefined ? null : new Prisma.Decimal(ocrReceipt.confidence.toFixed(4)),
        correctedPlate: confirmedPlate === ocrReceipt.recognizedPlate ? null : confirmedPlate,
      } });
    }
    await audit(tx, actorUserId, borderPostId, operation.id, "OPERATION_INITIATED", "Started a border operation.");
    await audit(tx, actorUserId, borderPostId, operation.id, "VEHICLE_IDENTIFICATION_SOURCE_RECORDED", ocrReceipt
      ? `Plate identification was operator-confirmed from ${ocrReceipt.provider} model ${ocrReceipt.model}; no source image was retained.`
      : "Vehicle identification was entered and confirmed manually.");
    return serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id: operation.id }, include: fullOperationInclude }));
  }, { isolationLevel: "Serializable" });
}

const fullOperationInclude = {
  vehicle: { include: { category: { include: { group: true } } } }, borderPost: true,
  operator: { select: { id: true, name: true, email: true } }, device: { select: { id: true, label: true, serialNumber: true } },
  assessment: { include: { lines: true, paymentAttempts: { include: { events: { orderBy: { receivedAt: "asc" as const } } } }, receipts: { orderBy: { issuedAt: "desc" as const } } } },
  events: { include: { actor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" as const } },
  ocrEvidence: { include: { verifiedBy: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.BorderOperationInclude;

export async function verifyOperationVehicle(id: string, input: unknown, actorUserId: string, borderPostId: string) {
  const data = verifyVehicleSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const operation = await tx.borderOperation.findFirst({ where: { id, borderPostId }, include: { vehicle: { include: { category: { include: { group: true } } } } } });
    if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
    if (operation.status !== "INITIATED") throw serviceError("Only initiated operations can verify vehicle details.", "INVALID_TRANSITION");
    const matchesVehicle = data.observedPlate === operation.vehicle.normalizedPlate && data.observedCountry === operation.vehicle.issuingCountry;
    if (!matchesVehicle || !operation.vehicle.category.active || !operation.vehicle.category.group.active) {
      const reason = !matchesVehicle ? "Manually confirmed registration details did not match the vehicle record." : "Vehicle category or group is inactive.";
      const updated = await transition(tx, operation, "UNDER_REVIEW", actorUserId, "VEHICLE_VERIFICATION_REVIEW", reason, { reviewReason: reason });
      await audit(tx, actorUserId, borderPostId, id, "VEHICLE_VERIFICATION_REVIEW", reason);
      return serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id: updated.id }, include: fullOperationInclude }));
    }
    const verifiedAt = new Date();
    await tx.borderOperation.update({ where: { id }, data: {
      status: "VEHICLE_VERIFIED", verifiedAt,
      vehicleSnapshot: { normalizedPlate: operation.vehicle.normalizedPlate, issuingCountry: operation.vehicle.issuingCountry, categoryId: operation.vehicle.categoryId, categoryCode: operation.vehicle.category.code, categoryName: operation.vehicle.category.name, groupCode: operation.vehicle.category.group.code, groupName: operation.vehicle.category.group.name, grossWeight: operation.vehicle.grossWeight?.toString() ?? null, axleCount: operation.vehicle.axleCount, seatingCapacity: operation.vehicle.seatingCapacity, vehicleUsage: operation.vehicle.vehicleUsage, trailerConfiguration: operation.vehicle.trailerConfiguration, verifiedAt: verifiedAt.toISOString() },
    } });
    await tx.operationEvent.create({ data: { operationId: id, actorUserId, eventType: "VEHICLE_MANUALLY_VERIFIED", fromStatus: operation.status, toStatus: "VEHICLE_VERIFIED", summary: "Operator confirmed the registry plate and country against the vehicle record." } });
    await tx.vehicleOcrEvidence.updateMany({ where: { operationId: id, verifiedAt: null }, data: { verifiedByUserId: actorUserId, verifiedAt, correctedPlate: data.observedPlate } });
    await audit(tx, actorUserId, borderPostId, id, "VEHICLE_MANUALLY_VERIFIED", "Verified vehicle details against the registry.");
    return serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id }, include: fullOperationInclude }));
  }, { isolationLevel: "Serializable" });
}

export async function assessOperation(id: string, input: unknown, actorUserId: string, borderPostId: string) {
  const data = assessOperationSchema.parse(input) as AssessOperationInput;
  const operation = await prisma.borderOperation.findFirst({ where: { id, borderPostId }, include: { vehicle: { include: { category: true } }, assessment: { select: { idempotencyKey: true } } } });
  if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
  if (operation.status !== "VEHICLE_VERIFIED") {
    if (operation.assessment?.idempotencyKey === data.idempotencyKey) {
      const assessment = await prisma.taxAssessment.findUniqueOrThrow({ where: { operationKey: operation.reference }, include: { lines: true } });
      const current = await prisma.borderOperation.findUniqueOrThrow({ where: { id }, include: fullOperationInclude });
      return { operation: serializeOperationDetail(current), assessment: serializeAssessment(assessment) };
    }
    if (operation.assessment) throw serviceError("This operation already has an assessment with a different idempotency key.", "ASSESSMENT_ALREADY_EXISTS");
    throw serviceError("Verify vehicle details before assessment.", "INVALID_TRANSITION");
  }
  const vehicleSnapshot = safeJsonRecord(operation.vehicleSnapshot);
  const assessment = await createTaxAssessmentSnapshot({
    operationKey: operation.reference, operationId: operation.id, idempotencyKey: data.idempotencyKey, actorUserId,
    categoryId: operation.vehicle.categoryId,
    registrationCountry: operation.vehicle.issuingCountry,
    movementDirection: operation.movementDirection,
    assessmentDate: operation.createdAt.toISOString().slice(0, 10),
    ...(typeof vehicleSnapshot.grossWeight === "string" ? { grossWeight: vehicleSnapshot.grossWeight } : {}),
    ...(typeof vehicleSnapshot.axleCount === "number" ? { axleCount: vehicleSnapshot.axleCount } : {}),
    ...(typeof vehicleSnapshot.vehicleUsage === "string" ? { vehicleUsage: vehicleSnapshot.vehicleUsage } : {}),
    ...(typeof vehicleSnapshot.trailerConfiguration === "string" ? { trailerConfiguration: vehicleSnapshot.trailerConfiguration } : {}),
    ...(data.currency ? { currency: data.currency } : {}),
  });
  const nextStatus: OperationStatus = assessment.decision === "APPLICABLE" ? "AWAITING_PAYMENT" : "UNDER_REVIEW";
  const reason = assessment.decision === "APPLICABLE" ? null : `Assessment requires review (${assessment.decision}); tax treatment is not automatic clearance.`;
  return prisma.$transaction(async (tx) => {
    const current = await tx.borderOperation.findFirst({ where: { id, borderPostId } });
    if (!current) throw serviceError("Operation not found.", "NOT_FOUND");
    if (current.status === "VEHICLE_VERIFIED") {
      const assessed = await transition(tx, current, "ASSESSED", actorUserId, "TAX_ASSESSMENT_RECORDED", reason ?? "Server tax assessment recorded; payment verification is still required.", { assessedAt: new Date(), ...(reason ? { reviewReason: reason } : {}) });
      const updated = nextStatus === "AWAITING_PAYMENT"
        ? await transition(tx, assessed, nextStatus, actorUserId, "PAYMENT_VERIFICATION_REQUIRED", "Assessment is applicable. Authoritative payment verification is required before clearance.")
        : await transition(tx, assessed, nextStatus, actorUserId, "ASSESSMENT_REQUIRES_REVIEW", reason ?? "Tax assessment requires review.", { reviewReason: reason });
      await audit(tx, actorUserId, borderPostId, id, "TAX_ASSESSMENT_RECORDED", reason ?? "Recorded the server-generated tax assessment.");
      return { operation: serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id: updated.id }, include: fullOperationInclude })), assessment: serializeAssessment(assessment) };
    }
    if (current.status === nextStatus) return { operation: serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id }, include: fullOperationInclude })), assessment: serializeAssessment(assessment) };
    throw serviceError("The operation changed while its assessment was being saved.", "CONCURRENT_TRANSITION");
  }, { isolationLevel: "Serializable" });
}

export async function cancelOperation(id: string, actorUserId: string, reason: string, scope: { borderPostId?: string; admin?: boolean } = {}) {
  const parsedReason = reason.trim();
  if (parsedReason.length < 5 || parsedReason.length > 2000) throw serviceError("Provide a cancellation reason between 5 and 2000 characters.", "INVALID_REASON");
  return prisma.$transaction(async (tx) => {
    const operation = await tx.borderOperation.findFirst({ where: { id, ...(scope.borderPostId ? { borderPostId: scope.borderPostId } : {}) } });
    if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
    if (operation.status === "CLEARED" || operation.status === "CANCELLED" || operation.status === "READY_FOR_CLEARANCE") throw serviceError("This operation cannot be cancelled in its current state.", "INVALID_TRANSITION");
    if (!scope.admin && operation.operatorUserId !== actorUserId) throw serviceError("Only the creating operator may cancel this operation.", "FORBIDDEN");
    const updated = await transition(tx, operation, "CANCELLED", actorUserId, "OPERATION_CANCELLED", parsedReason, { cancelledAt: new Date(), cancellationReason: parsedReason });
    await audit(tx, actorUserId, operation.borderPostId, id, "OPERATION_CANCELLED", parsedReason);
    return serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id: updated.id }, include: fullOperationInclude }));
  }, { isolationLevel: "Serializable" });
}

export async function sendOperationToReview(id: string, actorUserId: string, reason: string, scope: { borderPostId?: string } = {}) {
  const parsedReason = reason.trim();
  if (parsedReason.length < 5 || parsedReason.length > 2000) throw serviceError("Provide a review reason between 5 and 2000 characters.", "INVALID_REASON");
  return prisma.$transaction(async (tx) => {
    const operation = await tx.borderOperation.findFirst({ where: { id, ...(scope.borderPostId ? { borderPostId: scope.borderPostId } : {}) } });
    if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
    const updated = await transition(tx, operation, "UNDER_REVIEW", actorUserId, "OPERATION_REVIEW_REQUESTED", parsedReason, { reviewReason: parsedReason });
    await audit(tx, actorUserId, operation.borderPostId, id, "OPERATION_REVIEW_REQUESTED", parsedReason);
    return serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id: updated.id }, include: fullOperationInclude }));
  }, { isolationLevel: "Serializable" });
}

export async function listOperatorVehicles(input: unknown, _actorUserId: string, borderPostId: string) {
  const filters = operatorVehicleSearchSchema.parse(input);
  const where: Prisma.VehicleWhereInput = {
    ...(filters.issuingCountry ? { issuingCountry: filters.issuingCountry } : {}),
    ...(filters.search ? { normalizedPlate: { contains: filters.search.toUpperCase().replace(/[\s-]+/g, "") } } : {}),
  };
  const [items, total, categories] = await Promise.all([
    prisma.vehicle.findMany({ where, orderBy: { normalizedPlate: "asc" }, skip: (filters.page - 1) * PAGE_SIZE, take: PAGE_SIZE, select: {
      id: true, normalizedPlate: true, issuingCountry: true, grossWeight: true, axleCount: true, seatingCapacity: true, vehicleUsage: true, trailerConfiguration: true,
      category: { select: { id: true, code: true, name: true, active: true, group: { select: { active: true, name: true } } } },
      operations: { where: { borderPostId }, orderBy: { createdAt: "desc" }, take: 5, select: { reference: true, movementDirection: true, status: true, createdAt: true } },
    } }),
    prisma.vehicle.count({ where }),
    prisma.vehicleCategory.findMany({ where: { active: true, group: { active: true } }, orderBy: [{ group: { name: "asc" } }, { name: "asc" }], select: { id: true, name: true, code: true, group: { select: { name: true } } } }),
  ]);
  return { items: items.map((item) => ({ ...item, grossWeight: item.grossWeight?.toString() ?? null, operations: item.operations.map((operation) => ({ ...operation, createdAt: operation.createdAt.toISOString() })) })), categories, total, page: filters.page, pageSize: PAGE_SIZE, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function registerOperatorVehicle(input: unknown, actorUserId: string, borderPostId: string) {
  const data = registerOperatorVehicleSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const category = await tx.vehicleCategory.findUnique({ where: { id: data.categoryId }, select: { id: true, active: true, code: true, name: true, group: { select: { active: true, name: true } } } });
    if (!category) throw serviceError("Choose a registered vehicle category.", "CATEGORY_NOT_FOUND");
    if (!category.active || !category.group.active) throw serviceError("New vehicles must use an active category and vehicle group.", "CATEGORY_INACTIVE");
    const vehicle = await tx.vehicle.create({ data: { normalizedPlate: data.normalizedPlate, issuingCountry: data.issuingCountry, categoryId: category.id, ...(data.grossWeight ? { grossWeight: new Prisma.Decimal(data.grossWeight) } : {}), ...(typeof data.axleCount === "number" ? { axleCount: data.axleCount } : {}), ...(typeof data.seatingCapacity === "number" ? { seatingCapacity: data.seatingCapacity } : {}), ...(data.vehicleUsage ? { vehicleUsage: data.vehicleUsage } : {}), ...(data.trailerConfiguration ? { trailerConfiguration: data.trailerConfiguration } : {}) }, select: { id: true, normalizedPlate: true, issuingCountry: true, category: { select: { id: true, code: true, name: true, active: true, group: { select: { active: true, name: true } } } } } });
    await audit(tx, actorUserId, borderPostId, vehicle.id, "VEHICLE_REGISTERED_BY_OPERATOR", "Registered a vehicle using plate, country and category only.");
    return vehicle;
  });
}

export async function exportOperations(input: OperationSearch) {
  const filters = operationSearchSchema.parse({ ...input, page: 1 });
  const items = await prisma.borderOperation.findMany({ where: buildWhere(filters), orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: operationListInclude });
  const rows = [
    ["Reference", "Plate", "Country", "Category", "Border post", "Movement", "Operator", "Assessment", "Currency", "Payment status", "Operation status", "Created at"],
    ...items.map((operation) => {
      const totals = safeJsonRecord(operation.assessment?.currencyTotals ?? null);
      const summary = Object.entries(totals).map(([currency, amount]) => `${currency} ${String(amount)}`).join("; ");
      const payment = operation.assessment?.paymentAttempts[0]?.status ?? "NO_ATTEMPTS";
      return [operation.reference, operation.vehicle.normalizedPlate, operation.vehicle.issuingCountry, operation.vehicle.category.name, operation.borderPost.name, operation.movementDirection, operation.operator.name, summary, Object.keys(totals).join("; "), payment, operation.status, operation.createdAt.toISOString()];
    }),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function parseOperationListQuery(input: Record<string, string | undefined>): OperationSearch {
  return operationSearchSchema.parse(input);
}

async function transition(tx: Prisma.TransactionClient, operation: { id: string; status: OperationStatus }, toStatus: OperationStatus, actorUserId: string, eventType: string, summary: string, extra: Prisma.BorderOperationUncheckedUpdateInput = {}) {
  if (!operationStatusSchema.safeParse(operation.status).success || !canTransitionOperation(operation.status, toStatus)) throw serviceError("This operation status transition is not permitted.", "INVALID_TRANSITION");
  const update = await tx.borderOperation.updateMany({ where: { id: operation.id, status: operation.status }, data: { ...extra, status: toStatus } });
  if (update.count !== 1) throw serviceError("The operation changed before this action completed.", "CONCURRENT_TRANSITION");
  await tx.operationEvent.create({ data: { operationId: operation.id, actorUserId, eventType, fromStatus: operation.status, toStatus, summary } });
  return tx.borderOperation.findUniqueOrThrow({ where: { id: operation.id } });
}

async function audit(tx: Prisma.TransactionClient, actorUserId: string, borderPostId: string, targetId: string, action: string, summary: string) {
  await tx.auditLog.create({ data: { actorUserId, borderPostId, targetId, targetType: "BORDER_OPERATION", action, summary } });
}

function createOperationReference() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `RTC-${date}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function serializeAssessment(assessment: { createdAt: Date; lines: Array<{ amount: Prisma.Decimal; [key: string]: unknown }>; [key: string]: unknown }) {
  return { ...assessment, createdAt: assessment.createdAt.toISOString(), lines: assessment.lines.map((line) => ({ ...line, amount: line.amount.toString() })) };
}

function serializeOperationListItem(operation: Prisma.BorderOperationGetPayload<{ include: typeof operationListInclude }>) {
  const attempts = operation.assessment?.paymentAttempts ?? [];
  const paymentStatus = attempts.find((attempt) => attempt.status === "REVIEW_REQUIRED")?.status
    ?? attempts.find((attempt) => attempt.status === "PENDING" || attempt.status === "CREATED")?.status
    ?? attempts[0]?.status ?? "NO_ATTEMPTS";
  const totals = safeJsonRecord(operation.assessment?.currencyTotals ?? null);
  return {
    id: operation.id, reference: operation.reference, movementDirection: operation.movementDirection, identificationMethod: operation.identificationMethod, status: operation.status,
    createdAt: operation.createdAt.toISOString(), updatedAt: operation.updatedAt.toISOString(),
    vehicle: { id: operation.vehicle.id, normalizedPlate: operation.vehicle.normalizedPlate, issuingCountry: operation.vehicle.issuingCountry, category: { id: operation.vehicle.category.id, code: operation.vehicle.category.code, name: operation.vehicle.category.name, active: operation.vehicle.category.active, group: { id: operation.vehicle.category.group.id, code: operation.vehicle.category.group.code, name: operation.vehicle.category.group.name } } },
    borderPost: operation.borderPost, operator: operation.operator,
    assessment: operation.assessment ? { decision: operation.assessment.decision, currencyTotals: totals, createdAt: operation.assessment.createdAt.toISOString(), lines: operation.assessment.lines.map((line) => ({ ...line, amount: line.amount.toString() })) } : null,
    paymentStatus,
    latestPayment: attempts[0] ? { ...attempts[0], amount: attempts[0].amount.toString(), createdAt: attempts[0].createdAt.toISOString(), verifiedAt: attempts[0].verifiedAt?.toISOString() ?? null } : null,
  };
}

function serializeOperationDetail(operation: Prisma.BorderOperationGetPayload<{ include: typeof fullOperationInclude }>) {
  return {
    ...serializeOperationListItem(operation as unknown as Prisma.BorderOperationGetPayload<{ include: typeof operationListInclude }>),
    vehicleSnapshot: operation.vehicleSnapshot,
    verifiedAt: operation.verifiedAt?.toISOString() ?? null,
    assessedAt: operation.assessedAt?.toISOString() ?? null,
    clearedAt: operation.clearedAt?.toISOString() ?? null,
    cancelledAt: operation.cancelledAt?.toISOString() ?? null,
    cancellationReason: operation.cancellationReason,
    reviewReason: operation.reviewReason,
    device: operation.device,
    assessment: operation.assessment ? {
      ...serializeAssessment(operation.assessment),
      paymentAttempts: operation.assessment.paymentAttempts.map((attempt) => ({ ...attempt, amount: attempt.amount.toString(), createdAt: attempt.createdAt.toISOString(), updatedAt: attempt.updatedAt.toISOString(), verifiedAt: attempt.verifiedAt?.toISOString() ?? null, events: attempt.events.map((event) => ({ ...event, receivedAt: event.receivedAt.toISOString() })) })),
      receipt: operation.assessment.receipts[0] ? { ...operation.assessment.receipts[0], issuedAt: operation.assessment.receipts[0].issuedAt.toISOString() } : null,
    } : null,
    events: operation.events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
    ocrEvidence: operation.ocrEvidence.map((evidence) => ({ ...evidence, confidence: evidence.confidence?.toString() ?? null, createdAt: evidence.createdAt.toISOString(), verifiedAt: evidence.verifiedAt?.toISOString() ?? null })),
  };
}
