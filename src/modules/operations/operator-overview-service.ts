import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { kigaliDate, kigaliDateBoundary, reportFiltersSchema, resolveReportRange } from "@/modules/reports/schema";

const operationStatuses = ["INITIATED", "VEHICLE_VERIFIED", "ASSESSED", "AWAITING_PAYMENT", "UNDER_REVIEW", "READY_FOR_CLEARANCE", "CLEARED", "CANCELLED"] as const;
const paymentStatuses = ["CREATED", "PENDING", "PROCESSING", "VERIFIED_PAID", "FAILED", "EXPIRED", "CANCELLED", "REVIEW_REQUIRED", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"] as const;

function dateAfter(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function countsByKey<T extends string>(rows: Array<{ [key: string]: unknown; _count: { _all: number } }>, key: string) {
  return new Map(rows.map((row) => [String(row[key]) as T, row._count._all]));
}

function total(counts: Map<string, number>) {
  return [...counts.values()].reduce((sum, value) => sum + value, 0);
}

export async function getOperatorOverview(operatorUserId: string, borderPostId: string) {
  const now = new Date();
  const range = resolveReportRange(reportFiltersSchema.parse({ preset: "7d" }), now);
  const today = kigaliDate(now);
  const operationScope: Prisma.BorderOperationWhereInput = { operatorUserId, borderPostId };
  const sevenDayScope: Prisma.BorderOperationWhereInput = { ...operationScope, createdAt: { gte: range.from, lt: range.to } };
  const todayScope: Prisma.BorderOperationWhereInput = { ...operationScope, createdAt: { gte: kigaliDateBoundary(today), lt: kigaliDateBoundary(dateAfter(today)) } };
  const paymentScope: Prisma.PaymentAttemptWhereInput = {
    createdAt: { gte: range.from, lt: range.to },
    assessment: { is: { operation: { is: { operatorUserId, borderPostId } } } },
  };

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.parse(`${range.startDate}T00:00:00Z`) + index * 86_400_000).toISOString().slice(0, 10);
    return { date, from: kigaliDateBoundary(date), to: kigaliDateBoundary(dateAfter(date)) };
  });

  const [periodStatusRows, todayStatusRows, currentStatusRows, paymentStatusRows, dailyRows] = await Promise.all([
    prisma.borderOperation.groupBy({ by: ["status"], where: sevenDayScope, _count: { _all: true } }),
    prisma.borderOperation.groupBy({ by: ["status"], where: todayScope, _count: { _all: true } }),
    prisma.borderOperation.groupBy({ by: ["status"], where: operationScope, _count: { _all: true } }),
    prisma.paymentAttempt.groupBy({ by: ["status"], where: paymentScope, _count: { _all: true } }),
    Promise.all(days.map((day) => prisma.borderOperation.groupBy({
      by: ["movementDirection"],
      where: { ...operationScope, createdAt: { gte: day.from, lt: day.to } },
      _count: { _all: true },
    }))),
  ]);

  const periodStatuses = countsByKey<(typeof operationStatuses)[number]>(periodStatusRows, "status");
  const todayStatuses = countsByKey<(typeof operationStatuses)[number]>(todayStatusRows, "status");
  const currentStatuses = countsByKey<(typeof operationStatuses)[number]>(currentStatusRows, "status");
  const paymentStatusesByCount = countsByKey<(typeof paymentStatuses)[number]>(paymentStatusRows, "status");
  const activity = days.map((day, index) => {
    const movements = countsByKey<"ENTRY" | "EXIT">(dailyRows[index], "movementDirection");
    return { date: day.date, entries: movements.get("ENTRY") ?? 0, exits: movements.get("EXIT") ?? 0 };
  });

  return {
    range: { startDate: range.startDate, endDate: range.endDate },
    totals: {
      operationsToday: total(todayStatuses),
      clearedToday: todayStatuses.get("CLEARED") ?? 0,
      operationsInPeriod: total(periodStatuses),
      entriesInPeriod: activity.reduce((sum, day) => sum + day.entries, 0),
      exitsInPeriod: activity.reduce((sum, day) => sum + day.exits, 0),
      awaitingPayment: currentStatuses.get("AWAITING_PAYMENT") ?? 0,
      underReview: currentStatuses.get("UNDER_REVIEW") ?? 0,
      clearedInPeriod: periodStatuses.get("CLEARED") ?? 0,
    },
    activity,
    operationStatuses: operationStatuses.map((status) => ({ name: status, count: periodStatuses.get(status) ?? 0 })).filter((item) => item.count > 0),
    paymentStatuses: paymentStatuses.map((status) => ({ name: status, count: paymentStatusesByCount.get(status) ?? 0 })).filter((item) => item.count > 0),
  };
}
