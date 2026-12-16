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
  reversalEvents?: Array<{ paymentAttemptId: string; amount: Prisma.Decimal | null; currency: string | null; fallbackAmount?: Prisma.Decimal | null; fallbackCurrency?: string | null }>,
) {
  const totals = new Map<string, { gross: Prisma.Decimal; refunds: Prisma.Decimal; reversals: Prisma.Decimal }>();
  const paymentReversals: NonNullable<typeof reversalEvents> = reversalEvents ?? attempts.filter((attempt) => attempt.status === "REVERSED").map((attempt) => ({
    paymentAttemptId: attempt.id,
    amount: attempt.confirmedAmount,
    currency: attempt.confirmedCurrency ?? attempt.currency,
  }));
  const reversedPaymentIds = new Set([...attempts.filter((attempt) => attempt.status === "REVERSED").map((attempt) => attempt.id), ...paymentReversals.map((event) => event.paymentAttemptId)]);
  const get = (currency: string) => totals.get(currency) ?? { gross: new Prisma.Decimal(0), refunds: new Prisma.Decimal(0), reversals: new Prisma.Decimal(0) };
  for (const attempt of attempts) {
    if (attempt.verificationStatus !== "VERIFIED" || !attempt.confirmedAmount || !["VERIFIED_PAID", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(attempt.status)) continue;
    const currency = (attempt.confirmedCurrency ?? attempt.currency).toUpperCase();
    const row = get(currency);
    row.gross = row.gross.plus(attempt.confirmedAmount);
    totals.set(currency, row);
  }
  const recordedReversals = new Set<string>();
  for (const event of paymentReversals) {
    if (recordedReversals.has(event.paymentAttemptId)) continue;
    recordedReversals.add(event.paymentAttemptId);
    const amount = event.amount ?? event.fallbackAmount;
    const currency = event.currency ?? event.fallbackCurrency;
    if (!amount || !currency) continue;
    const row = get(currency.toUpperCase());
    row.reversals = row.reversals.plus(amount);
    totals.set(currency.toUpperCase(), row);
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
