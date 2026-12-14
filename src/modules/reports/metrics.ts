import { Prisma } from "@/generated/postgresql/client";

export function csvCell(input: unknown) {
  let value = String(input ?? "");
  if (/^[\s]*[=+@\-\t\r]/.test(value)) value = `'${value}`;
  return `"${value.replaceAll('"', '""')}"`;
}

export function csvDocument(headers: string[], rows: Array<Array<unknown>>) {
  return [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\r\n");
}

export function snapshotString(value: unknown, key: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  return typeof record[key] === "string" ? record[key] as string : null;
}

export function snapshotRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export const financeReportSections = ["overview", "revenue", "payments", "outstanding", "reconciliation"] as const;
export function canAccessReport(role: string, section: string) {
  return role === "CENTRAL_ADMIN" || (role === "FINANCE" && (financeReportSections as readonly string[]).includes(section));
}
export function calculateCollections(
  attempts: Array<{ id: string; status: string; verificationStatus: string; confirmedAmount: Prisma.Decimal | null; confirmedCurrency: string | null; currency: string }>,
  refunds: Array<{ paymentAttemptId: string; amount: Prisma.Decimal; currency: string }>,
) {
  const totals = new Map<string, { gross: Prisma.Decimal; refunds: Prisma.Decimal; reversals: Prisma.Decimal }>();
  const reversedPaymentIds = new Set(attempts.filter((attempt) => attempt.status === "REVERSED").map((attempt) => attempt.id));
  const get = (currency: string) => totals.get(currency) ?? { gross: new Prisma.Decimal(0), refunds: new Prisma.Decimal(0), reversals: new Prisma.Decimal(0) };
  for (const attempt of attempts) {
    if (attempt.verificationStatus !== "VERIFIED" || !attempt.confirmedAmount || !["VERIFIED_PAID", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(attempt.status)) continue;
    const currency = (attempt.confirmedCurrency ?? attempt.currency).toUpperCase();
    const row = get(currency);
    row.gross = row.gross.plus(attempt.confirmedAmount);
    if (attempt.status === "REVERSED") row.reversals = row.reversals.plus(attempt.confirmedAmount);
    totals.set(currency, row);
  }
  for (const refund of refunds) {
    if (reversedPaymentIds.has(refund.paymentAttemptId)) continue;
    const currency = refund.currency.toUpperCase(); const row = get(currency);
    row.refunds = row.refunds.plus(refund.amount); totals.set(currency, row);
  }
  return [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([currency, row]) => ({
    currency, gross: row.gross.toString(), refunds: row.refunds.toString(), reversals: row.reversals.toString(),
    net: row.gross.minus(row.refunds).minus(row.reversals).toString(),
  }));
}

export function calculateOutstandingBalance(assessed: Prisma.Decimal, received: Prisma.Decimal, refunds: Prisma.Decimal, reversals: Prisma.Decimal) {
  const settled = Prisma.Decimal.max(new Prisma.Decimal(0), received.minus(refunds).minus(reversals));
  const outstanding = Prisma.Decimal.max(new Prisma.Decimal(0), assessed.minus(settled));
  return { settled, outstanding };
}

export function uniqueCount(ids: Iterable<string>) { return new Set(ids).size; }

export function successfulAttemptDuplicates(groups: Iterable<number>) {
  return [...groups].filter((count) => count > 1).length;
}
