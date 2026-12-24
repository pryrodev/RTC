import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import { Prisma, type OperationStatus, type PaymentAttemptStatus } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { createTaxAssessmentSnapshot, reassessNoMatchSnapshot } from "@/modules/tax-rules/calculation-service";
import {
  assessOperationSchema, createOperationSchema, driverRecordLookupSchema, operationSearchSchema, operationStatusSchema,
  registerOperatorVehicleSchema, verifyVehicleSchema,
  updateOperationMovementSchema, updateOperationCategorySchema, type AssessOperationInput, type OperationSearch,
} from "@/modules/operations/schema";
import { operatorVehicleSearchSchema } from "@/modules/operations/schema";
import { canTransitionOperation } from "@/modules/operations/state-machine";
import { verifyOcrReceipt } from "@/modules/ocr/receipt";
import { decryptDriverRecord, driverIdentityFromRecord, encryptDriverRecord, fingerprintDriverDocument, maskDriverDocumentNumber } from "@/modules/operations/driver-record-security";

const PAGE_SIZE = 20;
const EXACT_PLATE_MATCH_PAGE_SIZE = 676; // Maximum combinations of a two-letter issuing-country code.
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

async function reserveVehicleMovementVersion(tx: Prisma.TransactionClient, vehicleId: string) {
  try {
    return await tx.vehicle.update({
      where: { id: vehicleId },
      data: { movementVersion: { increment: 1 } },
      include: {
        category: { include: { group: true } },
        operations: {
          where: { status: { not: "CANCELLED" } },
          orderBy: { movementSequence: "desc" },
          take: 1,
          select: { movementDirection: true },
        },
      },
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
      throw serviceError("Choose a registered vehicle.", "VEHICLE_NOT_FOUND");
    }
    throw error;
  }
}

async function getLatestVehicleMovement(tx: Prisma.TransactionClient, vehicleId: string, excludingOperationId?: string) {
  return tx.borderOperation.findFirst({
    where: {
      vehicleId,
      status: { not: "CANCELLED" },
      ...(excludingOperationId ? { id: { not: excludingOperationId } } : {}),
    },
    orderBy: { movementSequence: "desc" },
    select: { id: true, movementDirection: true, movementSequence: true },
  });
}

function assertVehicleMovementCanFollow(movementDirection: "ENTRY" | "EXIT", previous: { movementDirection: "ENTRY" | "EXIT" } | null) {
  const expectedDirection = previous?.movementDirection === "ENTRY" ? "EXIT" : "ENTRY";
  if (movementDirection === expectedDirection) return;
  const message = movementDirection === "ENTRY"
    ? "This vehicle already has an entry without a later exit. Record its exit before another entry."
    : "This vehicle has no unmatched entry to exit. Record its entry before an exit.";
  throw serviceError(message, "MOVEMENT_SEQUENCE_CONFLICT");
}

const operationListInclude = {
  vehicle: {
    include: {
      category: { include: { group: true } },
      operations: {
        where: { status: { not: "CANCELLED" } },
        orderBy: { movementSequence: "desc" as const },
        take: 1,
        select: { id: true },
      },
    },
  },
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
  const [items, total, entries, exits, paymentComplete, awaitingPayment, underReview, borderPosts, operators, categories, groups, countries, currencies] = await Promise.all([
    prisma.borderOperation.findMany({ where, orderBy, skip: (filters.page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: operationListInclude }),
    prisma.borderOperation.count({ where }),
    prisma.borderOperation.count({ where: { AND: [where, { movementDirection: "ENTRY" }] } }),
    prisma.borderOperation.count({ where: { AND: [where, { movementDirection: "EXIT" }] } }),
    prisma.borderOperation.count({ where: { AND: [where, { status: "READY_FOR_CLEARANCE" }] } }),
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
    summary: { total, entries, exits, paymentComplete, awaitingPayment, underReview },
    page: filters.page, pageSize: PAGE_SIZE, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

function buildOperatorOperationWhere(actorUserId: string, borderPostId: string, search?: string): Prisma.BorderOperationWhereInput {
  const searchTerm = search?.trim().toUpperCase() ?? "";
  const plateTerm = searchTerm.replace(/[^A-Z0-9]/g, "");
  return {
    borderPostId,
    operatorUserId: actorUserId,
    ...(searchTerm ? { OR: [
      { reference: { contains: searchTerm } },
      ...(plateTerm.length >= 2 ? [{ vehicle: { normalizedPlate: { contains: plateTerm } } }] : []),
    ] } : {}),
  };
}

export async function listOperatorOperations(actorUserId: string, borderPostId: string, limit: 5 | 50 = 50, search?: string) {
  const items = await prisma.borderOperation.findMany({
    where: buildOperatorOperationWhere(actorUserId, borderPostId, search),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: operationListInclude,
  });
  return items.map(serializeOperationListItem);
}

export async function getOperatorHistoryStats(actorUserId: string, borderPostId: string, search?: string) {
  const where = buildOperatorOperationWhere(actorUserId, borderPostId, search);
  const [total, awaitingPayment, needsReview] = await Promise.all([
    prisma.borderOperation.count({ where }),
    prisma.borderOperation.count({ where: { AND: [where, { status: "AWAITING_PAYMENT" }] } }),
    prisma.borderOperation.count({ where: { AND: [where, { status: "UNDER_REVIEW" }] } }),
  ]);
  return { total, awaitingPayment, needsReview };
}

export async function findRecordedDriver(input: unknown) {
  const lookup = driverRecordLookupSchema.parse(input);
  const fingerprint = lookup.lookupBy === "fingerprint"
    ? lookup.fingerprint
    : fingerprintDriverDocument(lookup);
  const operation = await prisma.borderOperation.findFirst({
    where: { driverDocumentFingerprint: fingerprint, driverRecordEncrypted: { not: null } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, driverRecordEncrypted: true, createdAt: true },
  });
  if (!operation) return null;
  const record = decryptDriverRecord(operation.driverRecordEncrypted, operation.id);
  return record ? { fingerprint, identity: driverIdentityFromRecord(record), lastSeenAt: operation.createdAt.toISOString() } : null;
}

export async function listVehicleDriverHistory(vehicleId: string) {
  const groups = await prisma.borderOperation.groupBy({
    by: ["driverDocumentFingerprint"],
    where: { vehicleId, driverDocumentFingerprint: { not: null }, driverRecordEncrypted: { not: null } },
    _max: { createdAt: true },
    orderBy: { _max: { createdAt: "desc" } },
    take: 20,
  });
  const latestConditions = groups.flatMap((group) => group.driverDocumentFingerprint && group._max.createdAt
    ? [{ driverDocumentFingerprint: group.driverDocumentFingerprint, createdAt: group._max.createdAt }]
    : []);
  if (latestConditions.length === 0) return [];
  const operations = await prisma.borderOperation.findMany({
    where: { vehicleId, OR: latestConditions },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      driverDocumentFingerprint: true,
      driverRecordEncrypted: true,
      createdAt: true,
      borderPost: { select: { name: true } },
    },
  });
  const byFingerprint = new Map<string, typeof operations[number]>();
  for (const operation of operations) {
    if (operation.driverDocumentFingerprint && !byFingerprint.has(operation.driverDocumentFingerprint)) {
      byFingerprint.set(operation.driverDocumentFingerprint, operation);
    }
  }
  return latestConditions.flatMap(({ driverDocumentFingerprint }) => {
    const operation = byFingerprint.get(driverDocumentFingerprint);
    if (!operation) return [];
    const record = decryptDriverRecord(operation.driverRecordEncrypted, operation.id);
    if (!record) return [];
    const identity = driverIdentityFromRecord(record);
    return [{
      fingerprint: driverDocumentFingerprint,
      fullName: identity.fullName,
      documentType: identity.documentType,
      maskedDocumentNumber: maskDriverDocumentNumber(identity.documentNumber),
      issuingCountry: identity.issuingCountry,
      lastSeenAt: operation.createdAt.toISOString(),
      lastBorderPost: operation.borderPost.name,
    }];
  });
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

export async function getOperatorOperation(id: string, operatorUserId: string, borderPostId: string) {
  const operation = await prisma.borderOperation.findFirst({
    where: { id, operatorUserId, borderPostId },
    include: fullOperationInclude,
  });
  return operation ? serializeOperationDetail(operation) : null;
}

export async function createOperation(input: unknown, actorUserId: string, borderPostId: string, deviceId: string) {
  const data = createOperationSchema.parse(input);
  let identificationMethod = data.identification?.method ?? "MANUAL";
  let ocrReceipt: ReturnType<typeof verifyOcrReceipt> | null = null;
  if (identificationMethod === "OCR") {
    try {
      ocrReceipt = verifyOcrReceipt(data.identification?.ocrReceipt ?? "", { actorUserId, deviceId });
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
      if (code !== "OCR_RECEIPT_INVALID") throw error;
      // Plate and country were already reviewed by the operator at the identify step.
      // An unusable proof may omit OCR evidence, but must not block recording movement.
      identificationMethod = "MANUAL";
    }
  }
  return runOperationTransaction(() => prisma.$transaction(async (tx) => {
    const previous = await tx.borderOperation.findUnique({
      where: { idempotencyKey: data.idempotencyKey },
      select: { id: true, operatorUserId: true, borderPostId: true, vehicleId: true, movementDirection: true },
    });
    if (previous) {
      if (previous.operatorUserId !== actorUserId || previous.borderPostId !== borderPostId || previous.vehicleId !== data.vehicleId || previous.movementDirection !== data.movementDirection) throw serviceError("This idempotency key was already used for a different operation.", "IDEMPOTENCY_CONFLICT");
      return serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id: previous.id }, include: fullOperationInclude }));
    }
    const vehicle = await reserveVehicleMovementVersion(tx, data.vehicleId);
    const movementSequence = vehicle.movementVersion;
    if (!vehicle.category.active || !vehicle.category.group.active) throw serviceError("Inactive vehicle classifications cannot begin new operations.", "CATEGORY_INACTIVE");
    assertVehicleMovementCanFollow(data.movementDirection, vehicle.operations[0] ?? null);
    const confirmedPlate = data.identification?.confirmedPlate ?? vehicle.normalizedPlate;
    if (ocrReceipt && confirmedPlate !== vehicle.normalizedPlate) throw serviceError("The selected vehicle does not match the confirmed OCR plate.", "OCR_PLATE_MISMATCH");
    const reference = createOperationReference();
    const verifiedAt = new Date();
    const isExit = data.movementDirection === "EXIT";
    const operationId = randomUUID();
    const operation = await tx.borderOperation.create({ data: {
      id: operationId,
      reference, idempotencyKey: data.idempotencyKey, movementDirection: data.movementDirection, movementSequence,
      status: isExit ? "EXIT_RECORDED" : "VEHICLE_VERIFIED", verifiedAt,
      vehicleSnapshot: { normalizedPlate: vehicle.normalizedPlate, issuingCountry: vehicle.issuingCountry, categoryId: vehicle.categoryId, categoryCode: vehicle.category.code, categoryName: vehicle.category.name, groupCode: vehicle.category.group.code, groupName: vehicle.category.group.name, grossWeight: vehicle.grossWeight?.toString() ?? null, axleCount: vehicle.axleCount, seatingCapacity: vehicle.seatingCapacity, vehicleUsage: vehicle.vehicleUsage, trailerConfiguration: vehicle.trailerConfiguration, verifiedAt: verifiedAt.toISOString() },
      driverRecordEncrypted: encryptDriverRecord(data.driverRecord, operationId),
      driverDocumentFingerprint: fingerprintDriverDocument(data.driverRecord),
      identificationMethod,
      vehicleId: vehicle.id, borderPostId, operatorUserId: actorUserId, deviceId,
      events: { create: [
        { actorUserId, eventType: "OPERATION_INITIATED", toStatus: "INITIATED", summary: "Started a border operation." },
        { actorUserId, eventType: isExit ? "EXIT_MOVEMENT_RECORDED" : "VEHICLE_MATCHED", fromStatus: "INITIATED", toStatus: isExit ? "EXIT_RECORDED" : "VEHICLE_VERIFIED", summary: isExit
          ? "Operator matched the vehicle and recorded its exit. FER assessment and payment are not due on exit."
          : "Operator matched the identified plate to the registry vehicle and recorded the movement." },
      ] },
      ...(ocrReceipt ? { ocrEvidence: { create: {
        receiptId: ocrReceipt.id, provider: ocrReceipt.provider, model: ocrReceipt.model,
        recognizedPlate: ocrReceipt.recognizedPlate, confidence: ocrReceipt.confidence === undefined ? null : new Prisma.Decimal(ocrReceipt.confidence.toFixed(4)),
        correctedPlate: confirmedPlate === ocrReceipt.recognizedPlate ? null : confirmedPlate,
      } } } : {}),
    } });
    await tx.auditLog.createMany({ data: [
      { actorUserId, borderPostId, targetId: operation.id, targetType: "BORDER_OPERATION", action: "OPERATION_INITIATED", summary: "Started a border operation with an operator-matched registry vehicle." },
      { actorUserId, borderPostId, targetId: operation.id, targetType: "BORDER_OPERATION", action: "VEHICLE_IDENTIFICATION_SOURCE_RECORDED", summary: ocrReceipt
        ? `Plate identification was operator-confirmed from ${ocrReceipt.provider} model ${ocrReceipt.model}; no source image was retained.`
        : "Vehicle identification was entered and confirmed manually." },
      { actorUserId, borderPostId, targetId: operation.id, targetType: "BORDER_OPERATION", action: "DRIVER_RECORD_CAPTURED", summary: "Operator reviewed the driver's identity fields and captured a signature. Source document image was not retained." },
      ...(isExit ? [{ actorUserId, borderPostId, targetId: operation.id, targetType: "BORDER_OPERATION", action: "EXIT_MOVEMENT_RECORDED", summary: "Recorded the vehicle exit without creating an FER assessment or payment." }] : []),
    ] });
    return {
      id: operation.id,
      reference: operation.reference,
      movementDirection: operation.movementDirection,
      status: operation.status,
      driverRecord: data.driverRecord,
      vehicle: {
        id: vehicle.id,
        normalizedPlate: vehicle.normalizedPlate,
        issuingCountry: vehicle.issuingCountry,
        grossWeight: vehicle.grossWeight?.toString() ?? null,
        axleCount: vehicle.axleCount,
        seatingCapacity: vehicle.seatingCapacity,
        vehicleUsage: vehicle.vehicleUsage,
        trailerConfiguration: vehicle.trailerConfiguration,
        category: {
          id: vehicle.category.id,
          name: vehicle.category.name,
          active: vehicle.category.active,
          group: { name: vehicle.category.group.name, active: vehicle.category.group.active },
        },
        operations: [],
      },
    };
  }, { isolationLevel: "Serializable", maxWait: 10_000, timeout: 15_000 }));
}

async function runOperationTransaction<T>(run: () => Promise<T>): Promise<T> {
  const delays = [100, 250];
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
      const causeCode = typeof error === "object" && error !== null && "cause" in error
        && typeof error.cause === "object" && error.cause !== null && "code" in error.cause
        ? error.cause.code
        : undefined;
      const isSerializationConflict = code === "P2034" || code === "40001" || causeCode === "40001";
      if (!isSerializationConflict || attempt >= delays.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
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
      await transition(tx, operation, "UNDER_REVIEW", actorUserId, "VEHICLE_VERIFICATION_REVIEW", reason, { reviewReason: reason });
      await audit(tx, actorUserId, borderPostId, id, "VEHICLE_VERIFICATION_REVIEW", reason);
      return serializeOperatorOperationProgress(operation, "UNDER_REVIEW", reason);
    }
    const verifiedAt = new Date();
    const updated = await tx.borderOperation.updateMany({ where: { id, status: "INITIATED" }, data: {
      status: "VEHICLE_VERIFIED", verifiedAt,
      vehicleSnapshot: { normalizedPlate: operation.vehicle.normalizedPlate, issuingCountry: operation.vehicle.issuingCountry, categoryId: operation.vehicle.categoryId, categoryCode: operation.vehicle.category.code, categoryName: operation.vehicle.category.name, groupCode: operation.vehicle.category.group.code, groupName: operation.vehicle.category.group.name, grossWeight: operation.vehicle.grossWeight?.toString() ?? null, axleCount: operation.vehicle.axleCount, seatingCapacity: operation.vehicle.seatingCapacity, vehicleUsage: operation.vehicle.vehicleUsage, trailerConfiguration: operation.vehicle.trailerConfiguration, verifiedAt: verifiedAt.toISOString() },
    } });
    if (updated.count !== 1) throw serviceError("The operation changed before vehicle confirmation completed.", "CONCURRENT_TRANSITION");
    await tx.operationEvent.create({ data: { operationId: id, actorUserId, eventType: "VEHICLE_MANUALLY_VERIFIED", fromStatus: operation.status, toStatus: "VEHICLE_VERIFIED", summary: "Operator confirmed the registry plate and country against the vehicle record." } });
    await tx.vehicleOcrEvidence.updateMany({ where: { operationId: id, verifiedAt: null }, data: { verifiedByUserId: actorUserId, verifiedAt, correctedPlate: data.observedPlate } });
    await audit(tx, actorUserId, borderPostId, id, "VEHICLE_MANUALLY_VERIFIED", "Verified vehicle details against the registry.");
    return serializeOperatorOperationProgress(operation, "VEHICLE_VERIFIED");
  }, { isolationLevel: "Serializable" });
}

type OperationWithVehicle = Prisma.BorderOperationGetPayload<{ include: { vehicle: { include: { category: { include: { group: true } } } } } }>;

function serializeOperatorOperationProgress(operation: OperationWithVehicle, status: OperationStatus, reviewReason: string | null = null) {
  const { vehicle } = operation;
  return {
    id: operation.id,
    reference: operation.reference,
    movementDirection: operation.movementDirection,
    status,
    reviewReason,
    assessment: null,
    vehicle: {
      id: vehicle.id,
      normalizedPlate: vehicle.normalizedPlate,
      issuingCountry: vehicle.issuingCountry,
      grossWeight: vehicle.grossWeight?.toString() ?? null,
      axleCount: vehicle.axleCount,
      seatingCapacity: vehicle.seatingCapacity,
      vehicleUsage: vehicle.vehicleUsage,
      trailerConfiguration: vehicle.trailerConfiguration,
      category: {
        id: vehicle.category.id,
        name: vehicle.category.name,
        active: vehicle.category.active,
        group: { name: vehicle.category.group.name, active: vehicle.category.group.active },
      },
      operations: [],
    },
  };
}

export async function assessOperation(id: string, input: unknown, actorUserId: string, borderPostId: string) {
  const data = assessOperationSchema.parse(input) as AssessOperationInput;
  const operation = await prisma.borderOperation.findFirst({ where: { id, borderPostId }, include: { vehicle: { include: { category: true } }, assessment: { select: { id: true, decision: true, idempotencyKey: true } } } });
  if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
  if (operation.movementDirection === "EXIT") throw serviceError("FER assessment applies to vehicle entry. This exit movement does not require an assessment or payment.", "EXIT_ASSESSMENT_NOT_REQUIRED");
  const retryingNoMatch = operation.status === "UNDER_REVIEW" && operation.assessment?.decision === "NO_MATCH";
  if (operation.status !== "VEHICLE_VERIFIED" && !retryingNoMatch) {
    if (operation.assessment) {
      const assessment = await prisma.taxAssessment.findUniqueOrThrow({ where: { operationKey: operation.reference }, include: { lines: true } });
      const current = await prisma.borderOperation.findUniqueOrThrow({ where: { id }, include: fullOperationInclude });
      return { operation: serializeOperationDetail(current), assessment: serializeAssessment(assessment) };
    }
    throw serviceError("Verify vehicle details before assessment.", "INVALID_TRANSITION");
  }
  const vehicleSnapshot = safeJsonRecord(operation.vehicleSnapshot);
  let assessment: Awaited<ReturnType<typeof createTaxAssessmentSnapshot>>;
  if (retryingNoMatch && operation.assessment) {
    assessment = await reassessNoMatchSnapshot({
      assessmentId: operation.assessment.id,
      operationId: operation.id,
      borderPostId,
      operationKey: operation.reference,
      idempotencyKey: data.idempotencyKey,
      actorUserId,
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
  } else {
    try {
      assessment = await createTaxAssessmentSnapshot({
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
    } catch (cause) {
      if (typeof cause !== "object" || cause === null || !("code" in cause) || cause.code !== "ASSESSMENT_ALREADY_EXISTS") throw cause;
      assessment = await prisma.taxAssessment.findUniqueOrThrow({ where: { operationKey: operation.reference }, include: { lines: true } });
    }
  }
  if (!assessment) throw serviceError("The saved assessment could not be loaded.", "ASSESSMENT_NOT_FOUND");
  const nextStatus: OperationStatus = assessment.decision === "APPLICABLE" ? "AWAITING_PAYMENT" : "UNDER_REVIEW";
  const reason = assessment.decision === "APPLICABLE" ? null : `Assessment requires review (${assessment.decision}); tax treatment is not automatic clearance.`;
  await prisma.$transaction(async (tx) => {
    const current = await tx.borderOperation.findFirst({ where: { id, borderPostId } });
    if (!current) throw serviceError("Operation not found.", "NOT_FOUND");
    if (current.status === "VEHICLE_VERIFIED") {
      const assessed = await transition(tx, current, "ASSESSED", actorUserId, "TAX_ASSESSMENT_RECORDED", reason ?? "Server tax assessment recorded; payment verification is still required.", { assessedAt: new Date(), ...(reason ? { reviewReason: reason } : {}) });
      await (nextStatus === "AWAITING_PAYMENT"
        ? transition(tx, assessed, nextStatus, actorUserId, "PAYMENT_VERIFICATION_REQUIRED", "Assessment is applicable. Authoritative payment verification is required before the collection can be marked complete.")
        : transition(tx, assessed, nextStatus, actorUserId, "ASSESSMENT_REQUIRES_REVIEW", reason ?? "Tax assessment requires review.", { reviewReason: reason }));
      await audit(tx, actorUserId, borderPostId, id, "TAX_ASSESSMENT_RECORDED", reason ?? "Recorded the server-generated tax assessment.");
    }
    else if (current.status === "UNDER_REVIEW" && retryingNoMatch) {
      if (nextStatus === "AWAITING_PAYMENT") {
        const assessed = await transition(tx, current, "ASSESSED", actorUserId, "TAX_ASSESSMENT_RETRIED", "A revised assessment found an applicable approved rule.", { assessedAt: new Date(), reviewReason: null });
        await transition(tx, assessed, "AWAITING_PAYMENT", actorUserId, "PAYMENT_VERIFICATION_REQUIRED", "The revised assessment is applicable. Authoritative payment verification is required before the collection can be marked complete.");
      } else {
        const changed = await tx.borderOperation.updateMany({ where: { id, borderPostId, status: "UNDER_REVIEW" }, data: { assessedAt: new Date(), reviewReason: reason } });
        if (changed.count !== 1) throw serviceError("The operation changed while its assessment was being retried.", "CONCURRENT_TRANSITION");
        await tx.operationEvent.create({ data: { operationId: id, actorUserId, eventType: "TAX_ASSESSMENT_RETRIED", fromStatus: "UNDER_REVIEW", toStatus: "UNDER_REVIEW", reason, summary: "Retried assessment after the prior NO_MATCH result; the operation still requires review." } });
      }
      await audit(tx, actorUserId, borderPostId, id, "TAX_ASSESSMENT_RETRIED", reason ?? "Retried the assessment using currently approved rules.");
    }
    else if (current.status !== nextStatus) throw serviceError("The operation changed while its assessment was being saved.", "CONCURRENT_TRANSITION");
  }, { isolationLevel: "Serializable", maxWait: 5_000, timeout: 15_000 });
  const updatedOperation = await prisma.borderOperation.findUniqueOrThrow({ where: { id }, include: fullOperationInclude });
  return { operation: serializeOperationDetail(updatedOperation), assessment: serializeAssessment(assessment) };
}

export async function updateOperatorOperationMovement(id: string, input: unknown, actorUserId: string, borderPostId: string) {
  const data = updateOperationMovementSchema.parse(input);
  await runOperationTransaction(() => prisma.$transaction(async (tx) => {
    const located = await tx.borderOperation.findFirst({
      where: { id, borderPostId, operatorUserId: actorUserId },
      select: { id: true, vehicleId: true },
    });
    if (!located) throw serviceError("Operation not found.", "NOT_FOUND");
    await reserveVehicleMovementVersion(tx, located.vehicleId);
    const operation = await tx.borderOperation.findFirst({
      where: { id, borderPostId, operatorUserId: actorUserId },
      select: { id: true, vehicleId: true, movementDirection: true, movementSequence: true, status: true, assessment: { select: { id: true } } },
    });
    if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
    if (operation.status !== "VEHICLE_VERIFIED" || operation.assessment) {
      throw serviceError("Movement can only be changed before an assessment is recorded.", "INVALID_TRANSITION");
    }
    const latest = await getLatestVehicleMovement(tx, operation.vehicleId);
    if (latest?.id !== operation.id) {
      throw serviceError("Movement cannot be changed because a later movement is already recorded for this vehicle.", "MOVEMENT_SEQUENCE_CONFLICT");
    }
    const previous = await getLatestVehicleMovement(tx, operation.vehicleId, operation.id);
    assertVehicleMovementCanFollow(data.movementDirection, previous);
    const changed = await tx.borderOperation.updateMany({
      where: { id, borderPostId, operatorUserId: actorUserId, status: "VEHICLE_VERIFIED", movementDirection: operation.movementDirection },
      data: { movementDirection: data.movementDirection, driverRecordEncrypted: encryptDriverRecord(data.driverRecord, operation.id), driverDocumentFingerprint: fingerprintDriverDocument(data.driverRecord) },
    });
    if (changed.count !== 1) throw serviceError("The operation changed before movement could be updated.", "CONCURRENT_TRANSITION");
    const summary = operation.movementDirection === data.movementDirection
      ? "Operator re-confirmed movement and replaced the encrypted driver record before assessment."
      : `Operator changed movement from ${operation.movementDirection} to ${data.movementDirection} and re-captured the driver record before assessment.`;
    await tx.operationEvent.create({ data: { operationId: id, actorUserId, eventType: "MOVEMENT_AND_DRIVER_RECORD_UPDATED", fromStatus: "VEHICLE_VERIFIED", toStatus: "VEHICLE_VERIFIED", summary } });
    await audit(tx, actorUserId, borderPostId, id, "MOVEMENT_AND_DRIVER_RECORD_UPDATED", summary);
  }, { isolationLevel: "Serializable", maxWait: 5_000, timeout: 10_000 }));
  const operation = await prisma.borderOperation.findFirst({ where: { id, borderPostId, operatorUserId: actorUserId }, include: fullOperationInclude });
  if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
  return serializeOperationDetail(operation);
}

export async function confirmOperatorCrossing(id: string, actorUserId: string, borderPostId: string) {
  await prisma.$transaction(async (tx) => {
    const operation = await tx.borderOperation.findFirst({
      where: { id, borderPostId, operatorUserId: actorUserId },
      select: { id: true, vehicleId: true, movementDirection: true, movementSequence: true, status: true, crossingConfirmedAt: true },
    });
    if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
    if (operation.crossingConfirmedAt) throw serviceError("This crossing has already been confirmed.", "CROSSING_ALREADY_CONFIRMED");

    const latest = await getLatestVehicleMovement(tx, operation.vehicleId);
    if (latest?.id !== operation.id) throw serviceError("A later movement is recorded for this vehicle. Confirm the latest movement instead.", "MOVEMENT_SEQUENCE_CONFLICT");

    const canConfirm = operation.movementDirection === "ENTRY"
      ? operation.status === "READY_FOR_CLEARANCE"
      : operation.status === "EXIT_RECORDED";
    if (!canConfirm) {
      throw serviceError(
        operation.movementDirection === "ENTRY"
          ? "Confirm entry after the RTC fee is verified and the vehicle physically crosses this border."
          : "Confirm exit after the vehicle physically crosses this border.",
        "CROSSING_NOT_READY",
      );
    }

    const crossingConfirmedAt = new Date();
    const updated = await tx.borderOperation.updateMany({
      where: { id, borderPostId, operatorUserId: actorUserId, status: operation.status, crossingConfirmedAt: null },
      data: { crossingConfirmedAt, crossingConfirmedByUserId: actorUserId },
    });
    if (updated.count !== 1) throw serviceError("The crossing changed before it could be confirmed.", "CONCURRENT_TRANSITION");

    const summary = `${operation.movementDirection === "ENTRY" ? "Entry" : "Exit"} crossing was physically confirmed at the border.`;
    await tx.operationEvent.create({ data: { operationId: id, actorUserId, eventType: "BORDER_CROSSING_CONFIRMED", fromStatus: operation.status, toStatus: operation.status, summary } });
    await audit(tx, actorUserId, borderPostId, id, "BORDER_CROSSING_CONFIRMED", summary);
  }, { isolationLevel: "Serializable", maxWait: 5_000, timeout: 10_000 });
  const operation = await prisma.borderOperation.findFirst({ where: { id, borderPostId, operatorUserId: actorUserId }, include: fullOperationInclude });
  if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
  return serializeOperationDetail(operation);
}

export async function updateOperatorOperationCategory(id: string, input: unknown, actorUserId: string, borderPostId: string) {
  const data = updateOperationCategorySchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const operation = await tx.borderOperation.findFirst({
      where: { id, borderPostId },
      include: {
        vehicle: { include: { category: { include: { group: true } } } },
        assessment: { select: { decision: true, _count: { select: { lines: true, paymentAttempts: true, receipts: true } } } },
      },
    });
    if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
    const canCorrectUnassessed = operation.status === "VEHICLE_VERIFIED" && operation.assessment === null;
    const canCorrectNoMatch = operation.status === "UNDER_REVIEW"
      && operation.assessment?.decision === "NO_MATCH"
      && operation.assessment._count.lines === 0
      && operation.assessment._count.paymentAttempts === 0
      && operation.assessment._count.receipts === 0;
    if (!canCorrectUnassessed && !canCorrectNoMatch) {
      throw serviceError("Category can only be corrected before payment, or while an unpaid NO MATCH result is under review.", "CATEGORY_CHANGE_NOT_ALLOWED");
    }
    if (operation.vehicle.categoryId === data.categoryId) throw serviceError("Choose a different vehicle category.", "CATEGORY_UNCHANGED");

    const category = await tx.vehicleCategory.findUnique({
      where: { id: data.categoryId },
      select: { id: true, code: true, name: true, active: true, group: { select: { code: true, name: true, active: true } } },
    });
    if (!category) throw serviceError("Choose a registered vehicle category.", "CATEGORY_NOT_FOUND");
    if (!category.active || !category.group.active) throw serviceError("Choose an active vehicle category.", "CATEGORY_INACTIVE");

    await tx.vehicle.update({
      where: { id: operation.vehicle.id, categoryId: operation.vehicle.categoryId },
      data: { categoryId: category.id },
    });
    const snapshot = {
      ...safeJsonRecord(operation.vehicleSnapshot),
      categoryId: category.id,
      categoryCode: category.code,
      categoryName: category.name,
      groupCode: category.group.code,
      groupName: category.group.name,
    } as Prisma.InputJsonValue;
    await tx.borderOperation.update({ where: { id: operation.id }, data: { vehicleSnapshot: snapshot } });
    const summary = `Corrected vehicle category from ${operation.vehicle.category.group.name} · ${operation.vehicle.category.name} to ${category.group.name} · ${category.name} before payment assessment.`;
    await tx.operationEvent.create({ data: {
      operationId: operation.id,
      actorUserId,
      eventType: "VEHICLE_CATEGORY_CORRECTED",
      fromStatus: operation.status,
      toStatus: operation.status,
      summary,
    } });
    await tx.auditLog.create({ data: {
      actorUserId,
      borderPostId,
      targetId: operation.id,
      targetType: "BORDER_OPERATION",
      action: "VEHICLE_CATEGORY_CORRECTED",
      summary,
    } });
    const updated = await tx.borderOperation.findUniqueOrThrow({ where: { id: operation.id }, include: fullOperationInclude });
    return serializeOperationDetail(updated);
  }, { isolationLevel: "Serializable", maxWait: 10_000, timeout: 15_000 });
}

export async function cancelOperation(id: string, actorUserId: string, reason: string, scope: { borderPostId?: string; admin?: boolean } = {}) {
  const parsedReason = reason.trim();
  if (parsedReason.length < 5 || parsedReason.length > 2000) throw serviceError("Provide a cancellation reason between 5 and 2000 characters.", "INVALID_REASON");
  return runOperationTransaction(() => prisma.$transaction(async (tx) => {
    const located = await tx.borderOperation.findFirst({
      where: { id, ...(scope.borderPostId ? { borderPostId: scope.borderPostId } : {}) },
      select: { id: true, vehicleId: true },
    });
    if (!located) throw serviceError("Operation not found.", "NOT_FOUND");
    await reserveVehicleMovementVersion(tx, located.vehicleId);
    const operation = await tx.borderOperation.findFirst({
      where: { id, ...(scope.borderPostId ? { borderPostId: scope.borderPostId } : {}) },
    });
    if (!operation) throw serviceError("Operation not found.", "NOT_FOUND");
    if (operation.status === "EXIT_RECORDED" || operation.status === "CLEARED" || operation.status === "RTC_RELEASED" || operation.status === "CANCELLED" || operation.status === "READY_FOR_CLEARANCE") throw serviceError("This operation cannot be cancelled in its current state.", "INVALID_TRANSITION");
    if (!scope.admin && operation.operatorUserId !== actorUserId) throw serviceError("Only the creating operator may cancel this operation.", "FORBIDDEN");
    const latest = await getLatestVehicleMovement(tx, operation.vehicleId);
    if (latest?.id !== operation.id) {
      throw serviceError("This operation cannot be cancelled because a later movement is already recorded for this vehicle.", "MOVEMENT_SEQUENCE_CONFLICT");
    }
    const updated = await transition(tx, operation, "CANCELLED", actorUserId, "OPERATION_CANCELLED", parsedReason, { cancelledAt: new Date(), cancellationReason: parsedReason });
    await audit(tx, actorUserId, operation.borderPostId, id, "OPERATION_CANCELLED", parsedReason);
    return serializeOperationDetail(await tx.borderOperation.findUniqueOrThrow({ where: { id: updated.id }, include: fullOperationInclude }));
  }, { isolationLevel: "Serializable" }));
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
  const pageSize = filters.exact === "true" ? EXACT_PLATE_MATCH_PAGE_SIZE : PAGE_SIZE;
  const normalizedSearch = filters.search.toUpperCase().replace(/[\s-]+/g, "");
  const where: Prisma.VehicleWhereInput = {
    ...(filters.issuingCountry ? { issuingCountry: filters.issuingCountry } : {}),
    ...(normalizedSearch ? { normalizedPlate: filters.exact === "true" ? normalizedSearch : { contains: normalizedSearch } } : {}),
  };
  const [items, total, categories] = await Promise.all([
    prisma.vehicle.findMany({ where, orderBy: [{ normalizedPlate: "asc" }, { issuingCountry: "asc" }], skip: (filters.page - 1) * pageSize, take: pageSize, select: {
      id: true, normalizedPlate: true, issuingCountry: true, grossWeight: true, axleCount: true, seatingCapacity: true, vehicleUsage: true, trailerConfiguration: true,
      category: { select: { id: true, code: true, name: true, active: true, group: { select: { active: true, name: true } } } },
      operations: { where: { borderPostId }, orderBy: { createdAt: "desc" }, take: 5, select: { reference: true, movementDirection: true, status: true, createdAt: true } },
    } }),
    prisma.vehicle.count({ where }),
    prisma.vehicleCategory.findMany({ where: { active: true, group: { active: true } }, orderBy: [{ group: { name: "asc" } }, { name: "asc" }], select: { id: true, name: true, code: true, group: { select: { name: true } } } }),
  ]);
  return { items: items.map((item) => ({ ...item, grossWeight: item.grossWeight?.toString() ?? null, operations: item.operations.map((operation) => ({ ...operation, createdAt: operation.createdAt.toISOString() })) })), categories, total, page: filters.page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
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
      const vehicleSnapshot = safeJsonRecord(operation.vehicleSnapshot);
      const summary = Object.entries(totals).map(([currency, amount]) => `${currency} ${String(amount)}`).join("; ");
      const payment = operation.assessment?.paymentAttempts[0]?.status ?? "NO_ATTEMPTS";
      const categoryName = typeof vehicleSnapshot.categoryName === "string" ? vehicleSnapshot.categoryName : operation.vehicle.category.name;
      return [operation.reference, operation.vehicle.normalizedPlate, operation.vehicle.issuingCountry, categoryName, operation.borderPost.name, operation.movementDirection, operation.operator.name, summary, Object.keys(totals).join("; "), payment, operation.status, operation.createdAt.toISOString()];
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
  return { id: operation.id, status: toStatus };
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

function serializeAssessment(assessment: { createdAt: Date; lines: Array<{ amount: Prisma.Decimal; taxTypeCode: string; currency: string; ruleSnapshot?: unknown; [key: string]: unknown }>; [key: string]: unknown }) {
  return { ...assessment, createdAt: assessment.createdAt.toISOString(), lines: assessment.lines.map((line) => ({ ...line, ruleSnapshot: safeJsonRecord((line.ruleSnapshot as Prisma.JsonValue | null) ?? null), amount: line.amount.toString() })) };
}

function serializeOperationListItem(operation: Prisma.BorderOperationGetPayload<{ include: typeof operationListInclude }>) {
  const attempts = operation.assessment?.paymentAttempts ?? [];
  const vehicleSnapshot = safeJsonRecord(operation.vehicleSnapshot);
  const category = operation.vehicle.category;
  const paymentStatus = attempts.find((attempt) => attempt.status === "REVIEW_REQUIRED")?.status
    ?? attempts.find((attempt) => attempt.status === "PENDING" || attempt.status === "CREATED")?.status
    ?? attempts[0]?.status ?? "NO_ATTEMPTS";
  const totals = safeJsonRecord(operation.assessment?.currencyTotals ?? null);
  return {
    id: operation.id, reference: operation.reference, movementDirection: operation.movementDirection, identificationMethod: operation.identificationMethod, status: operation.status,
    isLatestVehicleMovement: operation.vehicle.operations?.[0]?.id === operation.id,
    createdAt: operation.createdAt.toISOString(), updatedAt: operation.updatedAt.toISOString(),
    crossingConfirmedAt: operation.crossingConfirmedAt?.toISOString() ?? null,
    vehicle: { id: operation.vehicle.id, normalizedPlate: operation.vehicle.normalizedPlate, issuingCountry: operation.vehicle.issuingCountry, category: { id: typeof vehicleSnapshot.categoryId === "string" ? vehicleSnapshot.categoryId : category.id, code: typeof vehicleSnapshot.categoryCode === "string" ? vehicleSnapshot.categoryCode : category.code, name: typeof vehicleSnapshot.categoryName === "string" ? vehicleSnapshot.categoryName : category.name, active: category.active, group: { id: category.group.id, code: typeof vehicleSnapshot.groupCode === "string" ? vehicleSnapshot.groupCode : category.group.code, name: typeof vehicleSnapshot.groupName === "string" ? vehicleSnapshot.groupName : category.group.name } } },
    borderPost: operation.borderPost, operator: operation.operator,
    assessment: operation.assessment ? { decision: operation.assessment.decision, currencyTotals: totals, createdAt: operation.assessment.createdAt.toISOString(), lines: operation.assessment.lines.map((line) => ({ ...line, amount: line.amount.toString() })) } : null,
    paymentStatus,
    latestPayment: attempts[0] ? { ...attempts[0], amount: attempts[0].amount.toString(), createdAt: attempts[0].createdAt.toISOString(), verifiedAt: attempts[0].verifiedAt?.toISOString() ?? null } : null,
  };
}

function serializeOperationDetail(operation: Prisma.BorderOperationGetPayload<{ include: typeof fullOperationInclude }>) {
  const vehicle = operation.vehicle;
  const vehicleSnapshot = safeJsonRecord(operation.vehicleSnapshot);
  return {
    ...serializeOperationListItem(operation as unknown as Prisma.BorderOperationGetPayload<{ include: typeof operationListInclude }>),
    vehicle: {
      id: vehicle.id,
      normalizedPlate: vehicle.normalizedPlate,
      issuingCountry: vehicle.issuingCountry,
      grossWeight: vehicle.grossWeight?.toString() ?? null,
      axleCount: vehicle.axleCount,
      seatingCapacity: vehicle.seatingCapacity,
      vehicleUsage: vehicle.vehicleUsage,
      trailerConfiguration: vehicle.trailerConfiguration,
      category: { id: typeof vehicleSnapshot.categoryId === "string" ? vehicleSnapshot.categoryId : vehicle.category.id, name: typeof vehicleSnapshot.categoryName === "string" ? vehicleSnapshot.categoryName : vehicle.category.name, active: vehicle.category.active, group: { name: typeof vehicleSnapshot.groupName === "string" ? vehicleSnapshot.groupName : vehicle.category.group.name, active: vehicle.category.group.active } },
      operations: [],
    },
    vehicleSnapshot: operation.vehicleSnapshot,
    driverRecord: decryptDriverRecord(operation.driverRecordEncrypted, operation.id),
    verifiedAt: operation.verifiedAt?.toISOString() ?? null,
    assessedAt: operation.assessedAt?.toISOString() ?? null,
    clearedAt: operation.clearedAt?.toISOString() ?? null,
    rtcReleasedAt: operation.rtcReleasedAt?.toISOString() ?? null,
    cancelledAt: operation.cancelledAt?.toISOString() ?? null,
    cancellationReason: operation.cancellationReason,
    reviewReason: operation.reviewReason,
    device: operation.device,
    assessment: operation.assessment ? {
      ...serializeAssessment(operation.assessment),
      id: operation.assessment.id,
      decision: operation.assessment.decision,
      currencyTotals: safeJsonRecord(operation.assessment.currencyTotals),
      paymentAttempts: operation.assessment.paymentAttempts.map((attempt) => ({ ...attempt, amount: attempt.amount.toString(), createdAt: attempt.createdAt.toISOString(), updatedAt: attempt.updatedAt.toISOString(), verifiedAt: attempt.verifiedAt?.toISOString() ?? null, events: attempt.events.map((event) => ({ ...event, receivedAt: event.receivedAt.toISOString() })) })),
      receipt: operation.assessment.receipts[0] ? { ...operation.assessment.receipts[0], issuedAt: operation.assessment.receipts[0].issuedAt.toISOString() } : null,
    } : null,
    events: operation.events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
    ocrEvidence: operation.ocrEvidence.map((evidence) => ({ ...evidence, confidence: evidence.confidence?.toString() ?? null, createdAt: evidence.createdAt.toISOString(), verifiedAt: evidence.verifiedAt?.toISOString() ?? null })),
  };
}
