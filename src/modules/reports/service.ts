import "server-only";

import { Prisma, type PaymentAttemptStatus } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { kigaliDate, reportFiltersSchema, resolveReportRange, type ReportFilters } from "@/modules/reports/schema";
import { calculateCollections, calculateOutstandingBalance, snapshotRecord, snapshotString, uniqueCount, successfulAttemptDuplicates } from "@/modules/reports/metrics";

const PAGE_BATCH = 2_000;
const DETAIL_LIMIT = 200;
const MAX_REPORT_RECORDS = 100_000;
const paidStates: PaymentAttemptStatus[] = ["VERIFIED_PAID", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"];
const zero = () => new Prisma.Decimal(0);
function addAmount(map: Map<string, Prisma.Decimal>, key: string, value: Prisma.Decimal) { map.set(key, (map.get(key) ?? zero()).plus(value)); }
function sumAmounts(values: Prisma.Decimal[]) { return values.reduce((total, value) => total.plus(value), zero()); }
function decimal(value: Prisma.Decimal | null | undefined) { return value ?? zero(); }

function buildOperationDimensions(filters: ReportFilters): Prisma.BorderOperationWhereInput {
  const and: Prisma.BorderOperationWhereInput[] = [];
  const vehicleFilters: Prisma.VehicleWhereInput[] = [];
  if (filters.groupId) vehicleFilters.push({ category: { groupId: filters.groupId } });
  if (filters.categoryId) vehicleFilters.push({ categoryId: filters.categoryId });
  if (filters.registrationCountry) vehicleFilters.push({ issuingCountry: filters.registrationCountry });
  if (filters.taxTypeCode || filters.currency) {
    and.push({ assessment: { is: { lines: { some: {
      ...(filters.taxTypeCode ? { taxTypeCode: filters.taxTypeCode } : {}),
      ...(filters.currency ? { currency: filters.currency } : {}),
    } } } } });
  }
  if (filters.paymentStatus || filters.paymentMethod) {
    and.push({ assessment: { is: { paymentAttempts: { some: {
      ...(filters.paymentStatus ? { status: filters.paymentStatus as never } : {}),
      ...(filters.paymentMethod ? { channel: filters.paymentMethod } : {}),
    } } } } });
  }
  return {
    ...(filters.borderPostId ? { borderPostId: filters.borderPostId } : {}),
    ...(filters.operatorUserId ? { operatorUserId: filters.operatorUserId } : {}),
    ...(vehicleFilters.length ? { vehicle: { AND: vehicleFilters } } : {}),
    ...(filters.movementDirection ? { movementDirection: filters.movementDirection } : {}),
    ...(filters.operationStatus ? { status: filters.operationStatus as never } : {}),
    ...(and.length ? { AND: and } : {}),
  };
}

const operationInclude = {
  vehicle: { select: { id: true, normalizedPlate: true, issuingCountry: true, category: { select: { id: true, name: true, group: { select: { name: true } } } } } },
  borderPost: { select: { id: true, name: true } },
  operator: { select: { id: true, name: true } },
  assessment: { include: { lines: { select: { id: true, amount: true, currency: true, taxTypeCode: true, ruleSnapshot: true } }, paymentAttempts: { select: { status: true, verificationStatus: true, verifiedAt: true, amount: true, currency: true, confirmedAmount: true, confirmedCurrency: true, refunds: { where: { confirmedAt: { not: null } }, select: { amount: true, currency: true } } } } } },
  events: { select: { eventType: true, actorUserId: true, createdAt: true } },
} satisfies Prisma.BorderOperationInclude;

async function findAllOperations(where: Prisma.BorderOperationWhereInput) {
  const all = [];
  for (let skip = 0; ; skip += PAGE_BATCH) {
    const batch = await prisma.borderOperation.findMany({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip, take: PAGE_BATCH, include: operationInclude });
    all.push(...batch);
    if (all.length > MAX_REPORT_RECORDS) throw new Error("This report matches more than 100,000 operations. Narrow the reporting period or filters and try again.");
    if (batch.length < PAGE_BATCH) return all;
  }
}

function createPaymentWhere(filters: ReportFilters, range: ReturnType<typeof resolveReportRange>, paidAt = false): Prisma.PaymentAttemptWhereInput {
  return {
    ...(paidAt ? { paidAt: { gte: range.from, lt: range.to } } : { createdAt: { gte: range.from, lt: range.to } }),
    ...(filters.paymentStatus ? { status: filters.paymentStatus as never } : {}),
    ...(filters.paymentMethod ? { channel: filters.paymentMethod } : {}),
    ...(filters.currency ? { currency: filters.currency } : {}),
    assessment: { is: { operation: { is: buildOperationDimensions({ ...filters, paymentStatus: undefined, paymentMethod: undefined }) } } },
  };
}

export async function getReports(input: unknown, options: { includeAllDetails?: boolean } = {}) {
  const filters = reportFiltersSchema.parse(input);
  const range = resolveReportRange(filters);
  const operationWhere: Prisma.BorderOperationWhereInput = { ...buildOperationDimensions(filters), createdAt: { gte: range.from, lt: range.to } };
  const paymentPeriodWhere = createPaymentWhere(filters, range);
  const [operations, borderPosts, groups, categories, operators, countries, currencies, taxTypes, methods, paymentAttempts, paymentStatusGroups, verificationGroups, paymentTotal, paymentsSuccessful, paymentsPending, paymentsFailed, paymentMethodGroups, reconciliationStatusGroups] = await Promise.all([
    findAllOperations(operationWhere),
    prisma.borderPost.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.vehicleGroup.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.vehicleCategory.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, groupId: true } }),
    prisma.user.findMany({ where: { staffProfile: { is: { role: "BORDER_OPERATOR" } } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.vehicle.findMany({ distinct: ["issuingCountry"], orderBy: { issuingCountry: "asc" }, select: { issuingCountry: true } }),
    prisma.currency.findMany({ orderBy: { code: "asc" }, select: { code: true } }),
    prisma.taxType.findMany({ orderBy: { name: "asc" }, select: { code: true, name: true } }),
    prisma.paymentAttempt.findMany({ where: { channel: { not: null } }, distinct: ["channel"], orderBy: { channel: "asc" }, select: { channel: true } }),
    findPaymentReportRows(paymentPeriodWhere, options.includeAllDetails ? undefined : DETAIL_LIMIT),
    prisma.paymentAttempt.groupBy({ by: ["status"], where: paymentPeriodWhere, _count: { _all: true } }),
    prisma.paymentAttempt.groupBy({ by: ["verificationStatus"], where: paymentPeriodWhere, _count: { _all: true } }),
    prisma.paymentAttempt.count({ where: paymentPeriodWhere }),
    prisma.paymentAttempt.count({ where: { AND: [paymentPeriodWhere, { status: { in: paidStates }, verificationStatus: "VERIFIED", confirmedAmount: { not: null } }] } }),
    prisma.paymentAttempt.count({ where: { AND: [paymentPeriodWhere, { status: { in: ["CREATED", "PENDING", "PROCESSING"] } }] } }),
    prisma.paymentAttempt.count({ where: { AND: [paymentPeriodWhere, { status: { in: ["FAILED", "EXPIRED", "CANCELLED"] } }] } }),
    prisma.paymentAttempt.groupBy({ by: ["channel"], where: { ...paymentPeriodWhere, channel: { not: null } }, _count: { _all: true } }),
    prisma.paymentAttempt.groupBy({ by: ["reconciliationStatus"], where: paymentPeriodWhere, _count: { _all: true } }),
  ]);

  const operationCounts = { total: operations.length, entries: 0, exits: 0, paymentComplete: 0, pending: 0, review: 0, cancelled: 0 };
  const categoryCounts = new Map<string, number>(); const countryCounts = new Map<string, number>(); const groupCounts = new Map<string, number>();
  const movementCounts = new Map<string, number>(); const statusCounts = new Map<string, number>();
  const borderCounts = new Map<string, { operations: number; paymentComplete: number; review: number; minutes: number; timed: number }>();
  const operatorCounts = new Map<string, { operations: number; paymentComplete: number; review: number; decisions: number }>();
  const monthlyRevenue = new Map<string, Prisma.Decimal>();
  const revenueByBorder = new Map<string, Map<string, Prisma.Decimal>>();
  const revenueByCategory = new Map<string, Map<string, Prisma.Decimal>>();
  const revenueByCountry = new Map<string, Map<string, Prisma.Decimal>>();
  const revenueByMethod = new Map<string, Map<string, Prisma.Decimal>>();
  const verifiedPaymentsByBorder = new Map<string, number>();
  const verifiedPaymentsByOperator = new Map<string, number>();
  const settledAssessmentOperationIds = new Set<string>();
  const pendingAssessmentRows: Array<{ assessmentReference: string; operationReference: string; vehicle: string; border: string; amount: string; settled: string; outstanding: string; currency: string; status: string }> = [];
  const appliedExemptionCounts = new Map<string, { name: string; count: number; ids: Set<string>; taxTypes: Set<string> }>();
  const dailyMovement = new Map<string, { date: string; entries: number; exits: number }>();
  const operationRows = operations.map((operation) => {
    const snapshot = snapshotRecord(operation.vehicleSnapshot);
    const category = snapshotString(snapshot, "categoryName") ?? operation.vehicle.category.name;
    const group = snapshotString(snapshot, "groupName") ?? operation.vehicle.category.group.name;
    const country = snapshotString(snapshot, "issuingCountry") ?? operation.vehicle.issuingCountry;
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
    groupCounts.set(group, (groupCounts.get(group) ?? 0) + 1);
    countryCounts.set(country, (countryCounts.get(country) ?? 0) + 1);
    movementCounts.set(operation.movementDirection, (movementCounts.get(operation.movementDirection) ?? 0) + 1);
    const dayKey = kigaliDate(operation.createdAt);
    const daily = dailyMovement.get(dayKey) ?? { date: dayKey, entries: 0, exits: 0 };
    if (operation.movementDirection === "ENTRY") daily.entries += 1; else daily.exits += 1;
    dailyMovement.set(dayKey, daily);
    statusCounts.set(operation.status, (statusCounts.get(operation.status) ?? 0) + 1);
    if (operation.movementDirection === "ENTRY") operationCounts.entries += 1; else operationCounts.exits += 1;
    if (operation.status === "READY_FOR_CLEARANCE") operationCounts.paymentComplete += 1;
    if (["INITIATED", "VEHICLE_VERIFIED", "ASSESSED", "AWAITING_PAYMENT"].includes(operation.status)) operationCounts.pending += 1;
    if (operation.status === "UNDER_REVIEW") operationCounts.review += 1;
    if (operation.status === "CANCELLED") operationCounts.cancelled += 1;
    const border = borderCounts.get(operation.borderPost.name) ?? { operations: 0, paymentComplete: 0, review: 0, minutes: 0, timed: 0 };
    const paymentVerifiedAt = operation.assessment?.paymentAttempts.find((attempt) => attempt.status === "VERIFIED_PAID" && attempt.verificationStatus === "VERIFIED")?.verifiedAt;
    border.operations += 1; if (operation.status === "READY_FOR_CLEARANCE") border.paymentComplete += 1; if (operation.status === "UNDER_REVIEW") border.review += 1;
    if (operation.status === "READY_FOR_CLEARANCE" && paymentVerifiedAt) { border.minutes += (paymentVerifiedAt.getTime() - operation.createdAt.getTime()) / 60_000; border.timed += 1; }
    borderCounts.set(operation.borderPost.name, border);
    const operator = operatorCounts.get(operation.operator.name) ?? { operations: 0, paymentComplete: 0, review: 0, decisions: 0 };
    operator.operations += 1; if (operation.status === "READY_FOR_CLEARANCE") operator.paymentComplete += 1; if (operation.status === "UNDER_REVIEW") operator.review += 1;
    operator.decisions += operation.events.filter((event) => event.actorUserId === operation.operatorUserId && /REVIEW|RELEASE|CANCEL/i.test(event.eventType)).length;
    operatorCounts.set(operation.operator.name, operator);

    const assessment = operation.assessment;
    if (assessment) {
      const assessedByCurrency = new Map<string, Prisma.Decimal>();
      for (const line of assessment.lines) {
        addAmount(assessedByCurrency, line.currency, line.amount);
        const snapshotLine = snapshotRecord(line.ruleSnapshot);
        const exemption = snapshotRecord(snapshotLine.exemption);
        const exemptionName = typeof exemption.name === "string" ? exemption.name : null;
        if (exemptionName) {
          const row = appliedExemptionCounts.get(exemptionName) ?? { name: exemptionName, count: 0, ids: new Set<string>(), taxTypes: new Set<string>() };
          row.count += 1; if (typeof exemption.id === "string") row.ids.add(exemption.id); row.taxTypes.add(line.taxTypeCode); appliedExemptionCounts.set(exemptionName, row);
        }
      }
      let assessmentFullyPaid = assessment.decision === "APPLICABLE" && assessedByCurrency.size > 0;
      for (const [currency, assessed] of assessment.decision === "APPLICABLE" ? assessedByCurrency : []) {
        const received = sumAmounts(assessment.paymentAttempts.filter((attempt) => attempt.verificationStatus === "VERIFIED" && paidStates.includes(attempt.status) && (attempt.confirmedCurrency ?? attempt.currency) === currency).map((attempt) => decimal(attempt.confirmedAmount)));
        const refunds = sumAmounts(assessment.paymentAttempts.filter((attempt) => attempt.status !== "REVERSED").flatMap((attempt) => attempt.refunds.filter((refund) => refund.currency === currency).map((refund) => refund.amount)));
        const reversals = sumAmounts(assessment.paymentAttempts.filter((attempt) => attempt.verificationStatus === "VERIFIED" && attempt.status === "REVERSED" && (attempt.confirmedCurrency ?? attempt.currency) === currency).map((attempt) => decimal(attempt.confirmedAmount)));
        const { settled, outstanding } = calculateOutstandingBalance(assessed, received, refunds, reversals);
        if (outstanding.greaterThan(0)) {
          assessmentFullyPaid = false;
          pendingAssessmentRows.push({ assessmentReference: assessment.operationKey, operationReference: operation.reference, vehicle: operation.vehicle.normalizedPlate, border: operation.borderPost.name, amount: assessed.toString(), settled: settled.toString(), outstanding: outstanding.toString(), currency, status: operation.status });
        }
      }
      if (assessmentFullyPaid) settledAssessmentOperationIds.add(operation.id);
    }
    return { reference: operation.reference, createdAt: operation.createdAt.toISOString(), direction: operation.movementDirection, status: operation.status, vehicle: operation.vehicle.normalizedPlate, category, group, country, border: operation.borderPost.name, operator: operation.operator.name };
  });

  const verifiedAttempts = await findAllPayments({ ...createPaymentWhere(filters, range, true), status: { in: filters.paymentStatus ? [filters.paymentStatus as PaymentAttemptStatus] : paidStates }, verificationStatus: "VERIFIED", confirmedAmount: { not: null } }, true);
  for (const attempt of verifiedAttempts) {
    const currency = (attempt.confirmedCurrency ?? attempt.currency).toUpperCase();
    const amount = decimal(attempt.confirmedAmount);
    if (attempt.paidAt) { const month = kigaliDate(attempt.paidAt).slice(0, 7); addAmount(monthlyRevenue, `${currency}|${month}`, amount); }
    const operation = attempt.assessment.operation;
    addBreakdown(revenueByBorder, currency, operation?.borderPost.name ?? "Unknown border", amount);
    addBreakdown(revenueByCategory, currency, operation?.vehicle.category.name ?? "Unknown category", amount);
    addBreakdown(revenueByCountry, currency, operation?.vehicle.issuingCountry ?? "Unknown country", amount);
    addBreakdown(revenueByMethod, currency, attempt.channel ?? "Not reported", amount);
    const borderName = operation?.borderPost.name ?? "Unknown border";
    const operatorName = operation?.operator.name ?? "Unknown operator";
    verifiedPaymentsByBorder.set(borderName, (verifiedPaymentsByBorder.get(borderName) ?? 0) + 1);
    verifiedPaymentsByOperator.set(operatorName, (verifiedPaymentsByOperator.get(operatorName) ?? 0) + 1);
  }
  const paymentEventScope: Prisma.PaymentAttemptWhereInput = {
    ...(filters.paymentStatus ? { status: filters.paymentStatus as PaymentAttemptStatus } : {}),
    ...(filters.paymentMethod ? { channel: filters.paymentMethod } : {}),
    ...(filters.currency ? { currency: filters.currency } : {}),
    assessment: { is: { operation: { is: buildOperationDimensions({ ...filters, paymentStatus: undefined, paymentMethod: undefined }) } } },
  };
  const [refundRows, reversalRows] = await Promise.all([
    prisma.paymentRefund.findMany({
      where: {
        confirmedAt: { gte: range.from, lt: range.to },
        paymentAttempt: { is: { ...paymentEventScope, ...(filters.paymentStatus ? {} : { status: { not: "REVERSED" } }) } },
      },
      select: { paymentAttemptId: true, amount: true, currency: true },
      take: MAX_REPORT_RECORDS + 1,
    }),
    prisma.paymentVerification.findMany({
      where: {
        createdAt: { gte: range.from, lt: range.to },
        providerStatus: "REVERSED",
        verificationStatus: "VERIFIED",
        paymentAttempt: { is: { ...paymentEventScope, ...(filters.paymentStatus ? {} : { status: "REVERSED" }), provider: "PESAPAL" } },
      },
      select: { paymentAttemptId: true, amount: true, currency: true, paymentAttempt: { select: { confirmedAmount: true, confirmedCurrency: true, amount: true, currency: true } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: MAX_REPORT_RECORDS + 1,
    }),
  ]);
  if (refundRows.length > MAX_REPORT_RECORDS) throw new Error("This report matches more than 100,000 confirmed refunds. Narrow the reporting period or filters and try again.");
  if (reversalRows.length > MAX_REPORT_RECORDS) throw new Error("This report matches more than 100,000 verified reversals. Narrow the reporting period or filters and try again.");
  const collections = calculateCollections(verifiedAttempts, refundRows, reversalRows.map((row) => ({
    paymentAttemptId: row.paymentAttemptId,
    amount: row.amount,
    currency: row.currency,
    fallbackAmount: row.paymentAttempt.confirmedAmount ?? row.paymentAttempt.amount,
    fallbackCurrency: row.paymentAttempt.confirmedCurrency ?? row.paymentAttempt.currency,
  })));
  const relatedExemptionIds = [...new Set([...appliedExemptionCounts.values()].flatMap((item) => [...item.ids]))];
  const exemptions = relatedExemptionIds.length ? await prisma.taxExemption.findMany({ where: { id: { in: relatedExemptionIds } }, select: { id: true, legalReference: true, reason: true } }) : [];
  const exemptionById = new Map(exemptions.map((item) => [item.id, item]));
  const exemptionRows = [...appliedExemptionCounts.values()].map((item) => {
    const configured = [...item.ids].map((id) => exemptionById.get(id)).find(Boolean);
    return { name: item.name, applications: item.count, legalReference: configured?.legalReference ?? "Not recorded", reason: configured?.reason ?? "Not recorded", taxTypes: [...item.taxTypes].sort().join(", ") };
  }).sort((a, b) => b.applications - a.applications);

  const payments = paymentAttempts.map((attempt) => ({ reference: attempt.internalReference, operation: attempt.assessment.operation?.reference ?? "—", border: attempt.assessment.operation?.borderPost.name ?? "—", operator: attempt.assessment.operation?.operator.name ?? "—", plate: attempt.assessment.operation?.vehicle.normalizedPlate ?? "—", amount: (attempt.confirmedAmount ?? attempt.amount).toString(), currency: attempt.confirmedCurrency ?? attempt.currency, method: attempt.channel ?? "Not reported", status: attempt.status, verification: attempt.verificationStatus, reconciliation: attempt.reconciliationStatus, createdAt: attempt.createdAt.toISOString() }));
  const reconciliationRows = payments.filter((row) => row.reconciliation !== "MATCHED");
  const previousDuration = range.to.getTime() - range.from.getTime();
  const previousFrom = new Date(range.from.getTime() - previousDuration);
  const [previousOperations, previousEntries, previousExits, previousPaymentComplete, previousReview, previousRevenue, reconciliationIssueCount, duplicateSuccessGroups] = await Promise.all([
    prisma.borderOperation.count({ where: { ...buildOperationDimensions(filters), createdAt: { gte: previousFrom, lt: range.from } } }),
    prisma.borderOperation.count({ where: { ...buildOperationDimensions(filters), movementDirection: "ENTRY", createdAt: { gte: previousFrom, lt: range.from } } }),
    prisma.borderOperation.count({ where: { ...buildOperationDimensions(filters), movementDirection: "EXIT", createdAt: { gte: previousFrom, lt: range.from } } }),
    prisma.borderOperation.count({ where: { ...buildOperationDimensions(filters), status: "READY_FOR_CLEARANCE", createdAt: { gte: previousFrom, lt: range.from } } }),
    prisma.borderOperation.count({ where: { ...buildOperationDimensions(filters), status: "UNDER_REVIEW", createdAt: { gte: previousFrom, lt: range.from } } }),
    prisma.paymentAttempt.groupBy({ by: ["confirmedCurrency"], where: { paidAt: { gte: previousFrom, lt: range.from }, status: { in: paidStates }, verificationStatus: "VERIFIED", confirmedAmount: { not: null }, assessment: { is: { operation: { is: buildOperationDimensions({ ...filters, paymentStatus: undefined, paymentMethod: undefined }) } } } }, _sum: { confirmedAmount: true } }),
    prisma.paymentAttempt.count({ where: { AND: [paymentPeriodWhere, { reconciliationStatus: { in: ["NOT_RECONCILED", "DISCREPANCY", "REVIEW_REQUIRED"] } }] } }),
    prisma.paymentAttempt.groupBy({ by: ["assessmentId"], where: { AND: [paymentPeriodWhere, { status: { in: paidStates }, verificationStatus: "VERIFIED", confirmedAmount: { not: null } }] }, _count: { _all: true } }),
  ]);
  const applicableAssessments = operations.filter((operation) => operation.assessment?.decision === "APPLICABLE").length;
  const settledAssessments = operations.filter((operation) => settledAssessmentOperationIds.has(operation.id)).length;
  const totals = {
    operations: operationCounts.total, entries: operationCounts.entries, exits: operationCounts.exits,
    uniqueVehicles: uniqueCount(operations.map((operation) => operation.vehicleId)), paymentComplete: operationCounts.paymentComplete, pending: operationCounts.pending,
    review: operationCounts.review, cancelled: operationCounts.cancelled,
    paymentCompletionRate: operationCounts.total ? operationCounts.paymentComplete / operationCounts.total * 100 : 0,
    averageProcessingMinutes: averageProcessingMinutes(operations),
    outstandingAssessments: pendingAssessmentRows.length,
    outstandingByCurrency: aggregateBalances(pendingAssessmentRows),
    paymentAttempts: paymentTotal,
    successfulPayments: paymentsSuccessful,
    paymentAttemptSuccessRate: paymentTotal ? paymentsSuccessful / paymentTotal * 100 : 0,
    applicableAssessments,
    settledAssessments,
    assessmentSettlementRate: applicableAssessments ? settledAssessments / applicableAssessments * 100 : 0,
    pendingPayments: paymentsPending,
    failedPayments: paymentsFailed,
    paymentVerificationFailures: verificationGroups.filter((item) => item.verificationStatus === "MISMATCH" || item.verificationStatus === "ERROR").reduce((sum, item) => sum + item._count._all, 0),
    duplicateSuccessfulPayments: successfulAttemptDuplicates(duplicateSuccessGroups.map((item) => item._count._all)),
    reconciliationIssues: reconciliationIssueCount,
  };
  const comparison = { operations: previousOperations, entries: previousEntries, exits: previousExits, paymentComplete: previousPaymentComplete, review: previousReview, grossRevenue: previousRevenue.flatMap((item) => item.confirmedCurrency ? [{ currency: item.confirmedCurrency, amount: item._sum.confirmedAmount?.toString() ?? "0" }] : []) };
  return {
    filters, range: { ...range, generatedAt: new Date().toISOString() }, totals, comparison, collections,
    revenueTrend: collections.flatMap(({ currency }) => [...monthlyRevenue.entries()].filter(([key]) => key.startsWith(`${currency}|`)).map(([key, amount]) => ({ currency, month: key.slice(currency.length + 1), amount: amount.toString() }))),
    movementTrend: [...dailyMovement.values()].sort((a, b) => a.date.localeCompare(b.date)),
    categories: mapCounts(categoryCounts), vehicleGroups: mapCounts(groupCounts), countries: mapCounts(countryCounts), movements: mapCounts(movementCounts), statuses: mapCounts(statusCounts),
    borderPerformance: [...borderCounts].map(([name, value]) => ({ name, ...value, verifiedPayments: verifiedPaymentsByBorder.get(name) ?? 0, averageMinutes: value.timed ? value.minutes / value.timed : null })),
    revenueByBorder: serializeBreakdown(revenueByBorder), revenueByCategory: serializeBreakdown(revenueByCategory), revenueByCountry: serializeBreakdown(revenueByCountry), revenueByMethod: serializeBreakdown(revenueByMethod),
    operatorPerformance: [...operatorCounts].map(([name, value]) => ({ name, ...value, verifiedPayments: verifiedPaymentsByOperator.get(name) ?? 0 })),
    paymentMethods: paymentMethodGroups.map((item) => ({ name: item.channel ?? "Not reported", count: item._count._all })).sort((a, b) => b.count - a.count), paymentStatuses: paymentStatusGroups.map((item) => ({ name: item.status, count: item._count._all })).sort((a, b) => b.count - a.count),
    reconciliationStatuses: reconciliationStatusGroups.map((item) => ({ name: item.reconciliationStatus, count: item._count._all })).sort((a, b) => b.count - a.count),
    operations: options.includeAllDetails ? operationRows : operationRows.slice(0, DETAIL_LIMIT), payments,
    outstanding: options.includeAllDetails ? pendingAssessmentRows : pendingAssessmentRows.slice(0, DETAIL_LIMIT), exemptions: exemptionRows,
    reconciliation: reconciliationRows,
    options: { borderPosts, groups, categories, operators, countries: countries.map((item) => item.issuingCountry), currencies: currencies.map((item) => item.code), taxTypes, methods: methods.flatMap((item) => item.channel ? [item.channel] : []) },
  };
}

async function findAllPayments(where: Prisma.PaymentAttemptWhereInput, paidAt: boolean) {
  const rows = [];
  for (let skip = 0; ; skip += PAGE_BATCH) {
    const batch = await prisma.paymentAttempt.findMany({ where, orderBy: [{ [paidAt ? "paidAt" : "createdAt"]: "asc" }, { id: "asc" }], skip, take: PAGE_BATCH, select: { id: true, status: true, verificationStatus: true, amount: true, currency: true, confirmedAmount: true, confirmedCurrency: true, paidAt: true, channel: true, assessment: { select: { operation: { select: { borderPost: { select: { name: true } }, operator: { select: { name: true } }, vehicle: { select: { issuingCountry: true, category: { select: { name: true } } } } } } } } } });
    rows.push(...batch);
    if (rows.length > MAX_REPORT_RECORDS) throw new Error("This report matches more than 100,000 payments. Narrow the reporting period or filters and try again.");
    if (batch.length < PAGE_BATCH) return rows;
  }
}

const paymentReportSelect = {
  id: true, internalReference: true, status: true, verificationStatus: true, reconciliationStatus: true,
  amount: true, currency: true, confirmedAmount: true, confirmedCurrency: true, channel: true, provider: true, createdAt: true,
  assessment: { select: { operation: { select: { reference: true, vehicle: { select: { normalizedPlate: true } }, borderPost: { select: { name: true } }, operator: { select: { name: true } } } } } },
  reconciliations: { orderBy: { createdAt: "desc" as const }, take: 1, select: { status: true, expectedAmount: true, actualAmount: true, expectedCurrency: true, actualCurrency: true, reason: true } },
} satisfies Prisma.PaymentAttemptSelect;

async function findPaymentReportRows(where: Prisma.PaymentAttemptWhereInput, take?: number) {
  if (take !== undefined) return prisma.paymentAttempt.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take, select: paymentReportSelect });
  const all = [];
  for (let skip = 0; ; skip += PAGE_BATCH) {
    const batch = await prisma.paymentAttempt.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: PAGE_BATCH, select: paymentReportSelect });
    all.push(...batch);
    if (all.length > MAX_REPORT_RECORDS) throw new Error("This report matches more than 100,000 payments. Narrow the reporting period or filters and try again.");
    if (batch.length < PAGE_BATCH) return all;
  }
}

function averageProcessingMinutes(operations: Awaited<ReturnType<typeof findAllOperations>>) {
  const completed = operations.flatMap((item) => {
    if (item.status !== "READY_FOR_CLEARANCE") return [];
    const verifiedAt = item.assessment?.paymentAttempts.find((attempt) => attempt.status === "VERIFIED_PAID" && attempt.verificationStatus === "VERIFIED")?.verifiedAt;
    return verifiedAt ? [{ createdAt: item.createdAt, verifiedAt }] : [];
  });
  if (!completed.length) return null;
  return completed.reduce((sum, item) => sum + ((item.verifiedAt.getTime() - item.createdAt.getTime()) / 60_000), 0) / completed.length;
}

function aggregateBalances(rows: Array<{ currency: string; outstanding: string }>) {
  const totals = new Map<string, Prisma.Decimal>();
  for (const row of rows) addAmount(totals, row.currency, new Prisma.Decimal(row.outstanding));
  return [...totals].map(([currency, amount]) => ({ currency, amount: amount.toString() }));
}

function addBreakdown(map: Map<string, Map<string, Prisma.Decimal>>, currency: string, label: string, amount: Prisma.Decimal) {
  const bucket = map.get(currency) ?? new Map<string, Prisma.Decimal>();
  addAmount(bucket, label, amount);
  map.set(currency, bucket);
}

function serializeBreakdown(map: Map<string, Map<string, Prisma.Decimal>>) {
  return [...map].flatMap(([currency, values]) => [...values].map(([label, amount]) => ({ currency, label, amount: amount.toString() }))).sort((a, b) => a.currency.localeCompare(b.currency) || new Prisma.Decimal(b.amount).comparedTo(a.amount));
}

function mapCounts(map: Map<string, number>) { return [...map].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)); }

export function normalizeReportFilters(input: Record<string, string | undefined>): ReportFilters {
  return reportFiltersSchema.parse(input);
}
