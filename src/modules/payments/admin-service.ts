import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";

const DEFAULT_PAGE_SIZE = 20;
const statuses = ["CREATED", "PENDING", "PROCESSING", "VERIFIED_PAID", "FAILED", "EXPIRED", "CANCELLED", "REVIEW_REQUIRED", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"] as const;
const sortFields = ["createdAt", "amount", "status", "merchantReference", "verificationStatus", "reconciliationStatus", "provider", "currency", "channel", "operation", "vehicle", "border", "operator"] as const;
type Filters = { q?: string; status?: string; verification?: string; reconciliation?: string; currency?: string; provider?: string; method?: string; from?: string; to?: string; sort?: string; direction?: string; page?: string; pageSize?: string };

function buildWhere(filters: Filters): Prisma.PaymentAttemptWhereInput {
  const q = filters.q?.trim().slice(0, 100);
  const from = filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from) ? new Date(`${filters.from}T00:00:00.000Z`) : undefined;
  const to = filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to) ? new Date(`${filters.to}T00:00:00.000Z`) : undefined;
  const operationSearch: Prisma.BorderOperationWhereInput = q ? { OR: [
    { reference: { contains: q } },
    { vehicle: { is: { normalizedPlate: { contains: q.toUpperCase() } } } },
    { borderPost: { is: { name: { contains: q } } } },
    { operator: { is: { name: { contains: q } } } },
  ] } : {};
  const search: Prisma.PaymentAttemptWhereInput = q ? { OR: [
    { merchantReference: { contains: q } },
    { internalReference: { contains: q } },
    { assessment: { is: { operation: { is: operationSearch } } } },
  ] } : {};
  return {
    ...(statuses.includes(filters.status as (typeof statuses)[number]) ? { status: filters.status as (typeof statuses)[number] } : {}),
    ...(filters.verification && ["UNVERIFIED", "PENDING", "VERIFIED", "MISMATCH", "ERROR"].includes(filters.verification) ? { verificationStatus: filters.verification as never } : {}),
    ...(filters.reconciliation && ["NOT_RECONCILED", "MATCHED", "DISCREPANCY", "REVIEW_REQUIRED"].includes(filters.reconciliation) ? { reconciliationStatus: filters.reconciliation as never } : {}),
    ...(filters.currency ? { currency: filters.currency.slice(0, 3).toUpperCase() } : {}),
    ...(filters.provider ? { provider: filters.provider.slice(0, 60) } : {}),
    ...(filters.method ? { channel: filters.method.slice(0, 40) } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: new Date(to.getTime() + 86_400_000) } : {}) } } : {}),
    ...search,
  };
}

export async function listAdminPayments(filters: Filters) {
  const where = buildWhere(filters);
  const page = Math.min(100_000, Math.max(1, Number.parseInt(filters.page ?? "1", 10) || 1));
  const requestedPageSize = Number.parseInt(filters.pageSize ?? String(DEFAULT_PAGE_SIZE), 10);
  const pageSize = [20, 50, 100].includes(requestedPageSize) ? requestedPageSize : DEFAULT_PAGE_SIZE;
  const field = sortFields.includes(filters.sort as (typeof sortFields)[number]) ? filters.sort as (typeof sortFields)[number] : "createdAt";
  const direction = filters.direction === "asc" ? "asc" : "desc";
  const orderBy: Prisma.PaymentAttemptOrderByWithRelationInput = field === "operation" ? { assessment: { operation: { reference: direction } } }
    : field === "vehicle" ? { assessment: { operation: { vehicle: { normalizedPlate: direction } } } }
    : field === "border" ? { assessment: { operation: { borderPost: { name: direction } } } }
    : field === "operator" ? { assessment: { operation: { operator: { name: direction } } } }
    : { [field === "channel" ? "channel" : field]: direction } as Prisma.PaymentAttemptOrderByWithRelationInput;
  const [rows, total, successful, discrepancies, revenue, providers, currencies, methods] = await Promise.all([
    prisma.paymentAttempt.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize, include: { receipt: { select: { id: true } }, assessment: { include: { operation: { include: { vehicle: { select: { normalizedPlate: true } }, borderPost: { select: { name: true } }, operator: { select: { name: true } } } } } } } }),
    prisma.paymentAttempt.count({ where }),
    prisma.paymentAttempt.count({ where: { AND: [where, { status: "VERIFIED_PAID", verificationStatus: "VERIFIED", confirmedAmount: { not: null } }] } }),
    prisma.paymentAttempt.count({ where: { AND: [where, { OR: [{ verificationStatus: "MISMATCH" }, { reconciliationStatus: { in: ["DISCREPANCY", "REVIEW_REQUIRED"] } }] }] } }),
    prisma.paymentAttempt.groupBy({ by: ["currency"], where: { AND: [where, { status: "VERIFIED_PAID", verificationStatus: "VERIFIED", confirmedAmount: { not: null } }] }, _sum: { confirmedAmount: true } }),
    prisma.paymentAttempt.findMany({ distinct: ["provider"], select: { provider: true }, orderBy: { provider: "asc" } }),
    prisma.paymentAttempt.findMany({ distinct: ["currency"], select: { currency: true }, orderBy: { currency: "asc" } }),
    prisma.paymentAttempt.findMany({ where: { channel: { not: null } }, distinct: ["channel"], select: { channel: true }, orderBy: { channel: "asc" } }),
  ]);
  return {
    rows: rows.map((row) => ({ ...row, amount: row.amount.toString(), confirmedAmount: row.confirmedAmount?.toString() ?? null, createdAt: row.createdAt.toISOString(), verifiedAt: row.verifiedAt?.toISOString() ?? null })),
    total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)),
    summary: { successful, discrepancies, revenue: revenue.map((row) => ({ currency: row.currency, amount: row._sum.confirmedAmount?.toString() ?? "0" })) },
    filters, options: { providers: providers.map((row) => row.provider), currencies: currencies.map((row) => row.currency), methods: methods.flatMap((row) => row.channel ? [row.channel] : []) },
  };
}

export async function exportAdminPayments(filters: Filters) {
  const where = buildWhere(filters);
  const rows = [];
  for (let skip = 0; ; skip += 10_000) {
    const batch = await prisma.paymentAttempt.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: 10_000, select: {
      internalReference: true, merchantReference: true, amount: true, currency: true, confirmedAmount: true, confirmedCurrency: true,
      channel: true, provider: true, status: true, verificationStatus: true, reconciliationStatus: true, createdAt: true, verifiedAt: true,
      assessment: { select: { operation: { select: { reference: true, vehicle: { select: { normalizedPlate: true } }, borderPost: { select: { name: true } }, operator: { select: { name: true } } } } } },
    } });
    rows.push(...batch);
    if (batch.length < 10_000) return rows;
  }
}

export async function getAdminPaymentDetail(id: string) {
  return prisma.paymentAttempt.findUnique({ where: { id }, include: {
    events: { orderBy: { receivedAt: "asc" } }, verifications: { orderBy: { createdAt: "desc" } },
    refunds: { orderBy: { createdAt: "desc" } }, reconciliations: { orderBy: { createdAt: "desc" } }, receipt: true,
    assessment: { include: {
      lines: { orderBy: [{ currency: "asc" }, { taxTypeCode: "asc" }] }, receipts: { orderBy: { issuedAt: "desc" } },
      paymentAttempts: { orderBy: { createdAt: "desc" }, include: { events: { orderBy: { receivedAt: "asc" } }, verifications: { orderBy: { createdAt: "desc" } }, refunds: { orderBy: { createdAt: "desc" } }, reconciliations: { orderBy: { createdAt: "desc" } }, receipt: true } },
      operation: { include: { vehicle: { include: { category: true } }, borderPost: true, operator: { select: { name: true } } } },
    } },
  } });
}

export async function getAdminPaymentSheetData(id: string) {
  const payment = await prisma.paymentAttempt.findUnique({
    where: { id },
    select: {
      id: true,
      internalReference: true,
      merchantReference: true,
      status: true,
      verificationStatus: true,
      reconciliationStatus: true,
      amount: true,
      currency: true,
      confirmedAmount: true,
      confirmedCurrency: true,
      provider: true,
      channel: true,
      providerTrackingId: true,
      providerStatusCode: true,
      confirmationCode: true,
      failureReason: true,
      initiatedAt: true,
      paidAt: true,
      lastVerifiedAt: true,
      assessmentId: true,
      receipt: { select: { receiptNumber: true, issuedAt: true } },
      assessment: {
        select: {
          lines: { select: { id: true, taxTypeCode: true, amount: true, currency: true } },
          operation: {
            select: {
              id: true,
              reference: true,
              status: true,
              movementDirection: true,
              vehicle: { select: { normalizedPlate: true, issuingCountry: true, category: { select: { name: true } } } },
              borderPost: { select: { name: true } },
              operator: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  if (!payment) return null;

  const operation = payment.assessment.operation;
  return {
    id: payment.id,
    internalReference: payment.internalReference,
    merchantReference: payment.merchantReference,
    status: payment.status,
    verificationStatus: payment.verificationStatus,
    reconciliationStatus: payment.reconciliationStatus,
    amount: payment.amount.toString(),
    currency: payment.currency,
    confirmedAmount: payment.confirmedAmount?.toString() ?? null,
    confirmedCurrency: payment.confirmedCurrency,
    provider: payment.provider,
    channel: payment.channel,
    providerTrackingId: payment.providerTrackingId,
    providerStatusCode: payment.providerStatusCode,
    confirmationCode: payment.confirmationCode,
    failureReason: payment.failureReason,
    initiatedAt: payment.initiatedAt?.toISOString() ?? null,
    paidAt: payment.paidAt?.toISOString() ?? null,
    lastVerifiedAt: payment.lastVerifiedAt?.toISOString() ?? null,
    assessmentId: payment.assessmentId,
    receipt: payment.receipt ? { receiptNumber: payment.receipt.receiptNumber, issuedAt: payment.receipt.issuedAt.toISOString() } : null,
    operation: operation ? {
      id: operation.id,
      reference: operation.reference,
      status: operation.status,
      movementDirection: operation.movementDirection,
      plate: operation.vehicle.normalizedPlate,
      issuingCountry: operation.vehicle.issuingCountry,
      category: operation.vehicle.category.name,
      borderPost: operation.borderPost.name,
      operator: operation.operator.name,
    } : null,
    assessmentLines: payment.assessment.lines.map((line) => ({
      id: line.id,
      taxTypeCode: line.taxTypeCode,
      amount: line.amount.toString(),
      currency: line.currency,
    })),
  };
}

type ReceiptFilters = { q?: string; from?: string; to?: string; page?: string };
function buildReceiptWhere(filters: ReceiptFilters, borderPostId?: string): Prisma.ReceiptWhereInput {
  const q = filters.q?.trim().slice(0, 100);
  const from = filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from) ? new Date(`${filters.from}T00:00:00.000Z`) : undefined;
  const to = filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to) ? new Date(`${filters.to}T00:00:00.000Z`) : undefined;
  if (to) to.setUTCDate(to.getUTCDate() + 1);
  const operationScope: Prisma.BorderOperationWhereInput = borderPostId ? { borderPostId } : {};
  const basePayment: Prisma.PaymentAttemptWhereInput = {
    status: "VERIFIED_PAID", verificationStatus: "VERIFIED",
    assessment: { is: { operation: { is: operationScope } } },
  };
  const paymentSearch: Prisma.PaymentAttemptWhereInput[] = q ? [
    { ...basePayment, internalReference: { contains: q } },
    { ...basePayment, merchantReference: { contains: q } },
    { ...basePayment, assessment: { is: { operation: { is: { ...operationScope, reference: { contains: q } } } } } },
    {
      ...basePayment,
      assessment: {
        is: {
          operation: {
            is: {
              ...operationScope,
              vehicle: { is: { normalizedPlate: { contains: q.toUpperCase() } } },
            },
          },
        },
      },
    },
    {
      ...basePayment,
      assessment: {
        is: {
          operation: {
            is: {
              ...operationScope,
              borderPost: { is: { name: { contains: q } } },
            },
          },
        },
      },
    },
  ] : [];
  const searchOr: Prisma.ReceiptWhereInput[] = q ? [
    { receiptNumber: { contains: q } },
    ...paymentSearch.map((paymentAttempt) => ({ paymentAttempt: { is: paymentAttempt } })),
  ] : [];
  return {
    issuedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) },
    paymentAttempt: { is: basePayment },
    ...(searchOr.length ? { OR: searchOr } : {}),
  };
}

async function listReceipts(filters: ReceiptFilters, borderPostId?: string) {
  const where = buildReceiptWhere(filters, borderPostId);
  const page = Math.max(1, Math.min(100_000, Number.parseInt(filters.page ?? "1", 10) || 1));
  const [rows, total, confirmedTotals] = await Promise.all([
    prisma.receipt.findMany({ where, orderBy: [{ issuedAt: "desc" }, { id: "desc" }], skip: (page - 1) * DEFAULT_PAGE_SIZE, take: DEFAULT_PAGE_SIZE, include: { paymentAttempt: { include: { assessment: { include: { operation: { include: { vehicle: { select: { normalizedPlate: true } }, borderPost: { select: { id: true, name: true } } } } } } } } } }),
    prisma.receipt.count({ where }),
    prisma.paymentAttempt.groupBy({
      by: ["confirmedCurrency"],
      where: {
        status: "VERIFIED_PAID",
        verificationStatus: "VERIFIED",
        confirmedAmount: { not: null },
        confirmedCurrency: { not: null },
        receipt: { is: where },
      },
      _sum: { confirmedAmount: true },
    }),
  ]);
  return {
    rows: rows.map((receipt) => {
      const payment = receipt.paymentAttempt;
      const operation = payment.assessment.operation;
      return { id: receipt.id, receiptNumber: receipt.receiptNumber, paymentAttemptId: payment.id, paymentReference: payment.internalReference, merchantReference: payment.merchantReference, operationReference: operation?.reference ?? "—", vehiclePlate: operation?.vehicle.normalizedPlate ?? "—", borderPost: operation?.borderPost.name ?? "—", borderPostId: operation?.borderPost.id ?? null, amount: (payment.confirmedAmount ?? payment.amount).toString(), currency: payment.confirmedCurrency ?? payment.currency, method: payment.channel ?? "—", issuedAt: receipt.issuedAt.toISOString() };
    }),
    total,
    confirmedTotalsByCurrency: confirmedTotals.flatMap((item) => item.confirmedCurrency && item._sum.confirmedAmount
      ? [{ currency: item.confirmedCurrency, amount: item._sum.confirmedAmount.toString() }]
      : []),
    page, pageCount: Math.max(1, Math.ceil(total / DEFAULT_PAGE_SIZE)),
  };
}

export async function listAdminReceipts(filters: ReceiptFilters) { return listReceipts(filters); }
export async function listOperatorReceipts(filters: ReceiptFilters, borderPostId: string) { return listReceipts(filters, borderPostId); }
