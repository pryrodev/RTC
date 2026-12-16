import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";

const monthKey = (date: Date) => date.toISOString().slice(0, 7);
const paidStates = ["VERIFIED_PAID", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"] as const;
const decimalMap = () => new Map<string, Prisma.Decimal>();
function add(map: Map<string, Prisma.Decimal>, key: string, amount: Prisma.Decimal) { map.set(key, (map.get(key) ?? new Prisma.Decimal(0)).plus(amount)); }

export async function getPaymentAnalytics() {
  const end = new Date();
  const start = new Date(end); start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0); start.setUTCMonth(start.getUTCMonth() - 11);
  const [attempts, collectionAttempts, confirmedRefunds, reversalVerifications] = await Promise.all([
    prisma.paymentAttempt.findMany({ where: { createdAt: { gte: start, lt: end } }, orderBy: { createdAt: "asc" }, select: {
      status: true, verificationStatus: true, channel: true, createdAt: true, confirmedAmount: true,
    } }),
    prisma.paymentAttempt.findMany({ where: {
      paidAt: { gte: start, lt: end }, status: { in: [...paidStates] }, verificationStatus: "VERIFIED", confirmedAmount: { not: null },
    }, orderBy: [{ paidAt: "asc" }, { id: "asc" }], select: {
      status: true, channel: true, currency: true, confirmedAmount: true, confirmedCurrency: true, paidAt: true,
      assessment: { select: { operation: { select: { borderPost: { select: { name: true } }, vehicle: { select: { category: { select: { name: true } } } } } } } },
    } }),
    prisma.paymentRefund.findMany({ where: { confirmedAt: { gte: start, lt: end } }, select: { amount: true, currency: true, confirmedAt: true } }),
    prisma.paymentVerification.findMany({ where: {
      createdAt: { gte: start, lt: end }, providerStatus: "REVERSED", verificationStatus: "VERIFIED",
      paymentAttempt: { is: { provider: "PESAPAL", status: "REVERSED" } },
    }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: {
      paymentAttemptId: true, amount: true, currency: true,
      paymentAttempt: { select: { confirmedAmount: true, confirmedCurrency: true, amount: true, currency: true } },
    } }),
  ]);
  const months = Array.from({ length: 12 }, (_, index) => { const date = new Date(start); date.setUTCMonth(start.getUTCMonth() + index); return monthKey(date); });
  const revenueByCurrency = new Map<string, Map<string, Prisma.Decimal>>();
  const borderRevenue = new Map<string, Prisma.Decimal>(); const categoryRevenue = new Map<string, Prisma.Decimal>();
  const methods = new Map<string, number>(); const monthlyPending = new Map<string, number>();
  const currencies = new Set<string>();
  let successful = 0; let failed = 0; let pending = 0;
  for (const attempt of attempts) {
    if (["CREATED", "PENDING", "PROCESSING"].includes(attempt.status)) { pending += 1; monthlyPending.set(monthKey(attempt.createdAt), (monthlyPending.get(monthKey(attempt.createdAt)) ?? 0) + 1); }
    if (["FAILED", "EXPIRED", "CANCELLED"].includes(attempt.status)) failed += 1;
    if (attempt.status === "VERIFIED_PAID" && attempt.verificationStatus === "VERIFIED" && attempt.confirmedAmount) successful += 1;
    const method = attempt.channel ?? "Not reported"; methods.set(method, (methods.get(method) ?? 0) + 1);
  }

  for (const attempt of collectionAttempts) {
    const currency = (attempt.confirmedCurrency ?? attempt.currency).toUpperCase();
    const amount = new Prisma.Decimal(attempt.confirmedAmount!);
    currencies.add(currency);
    const monthly = revenueByCurrency.get(currency) ?? decimalMap();
    add(monthly, monthKey(attempt.paidAt!), amount); revenueByCurrency.set(currency, monthly);
    const border = attempt.assessment.operation?.borderPost.name ?? "Unknown border";
    const category = attempt.assessment.operation?.vehicle.category.name ?? "Unknown category";
    add(borderRevenue, `${currency}|${border}`, amount);
    add(categoryRevenue, `${currency}|${category}`, amount);
  }

  const refundTotals = decimalMap();
  for (const refund of confirmedRefunds) { currencies.add(refund.currency.toUpperCase()); add(refundTotals, refund.currency.toUpperCase(), refund.amount); }
  const reversals = decimalMap();
  const reversedAttempts = new Set<string>();
  for (const verification of reversalVerifications) {
    if (reversedAttempts.has(verification.paymentAttemptId)) continue;
    reversedAttempts.add(verification.paymentAttemptId);
    const amount = verification.amount ?? verification.paymentAttempt.confirmedAmount ?? verification.paymentAttempt.amount;
    const currency = (verification.currency ?? verification.paymentAttempt.confirmedCurrency ?? verification.paymentAttempt.currency).toUpperCase();
    currencies.add(currency);
    add(reversals, currency, new Prisma.Decimal(amount));
  }
  for (const currency of currencies) { if (!refundTotals.has(currency)) refundTotals.set(currency, new Prisma.Decimal(0)); if (!reversals.has(currency)) reversals.set(currency, new Prisma.Decimal(0)); }
  const currencyList = [...currencies].sort();
  const grossFor = (currency: string) => [...(revenueByCurrency.get(currency)?.values() ?? [])].reduce((sum, item) => sum.plus(item), new Prisma.Decimal(0));
  const netFor = (currency: string) => grossFor(currency).minus(refundTotals.get(currency) ?? 0).minus(reversals.get(currency) ?? 0);
  return {
    months,
    revenue: Object.fromEntries(currencyList.map((currency) => [currency, Object.fromEntries(months.map((month) => [month, revenueByCurrency.get(currency)?.get(month)?.toString() ?? "0"]))])),
    borderRevenue: Object.fromEntries(currencyList.map((currency) => [currency, [...borderRevenue].filter(([key]) => key.startsWith(`${currency}|`)).map(([key, amount]) => ({ label: key.slice(currency.length + 1), amount: amount.toString() })).sort((a,b) => new Prisma.Decimal(b.amount).comparedTo(a.amount))])),
    categoryRevenue: Object.fromEntries(currencyList.map((currency) => [currency, [...categoryRevenue].filter(([key]) => key.startsWith(`${currency}|`)).map(([key, amount]) => ({ label: key.slice(currency.length + 1), amount: amount.toString() })).sort((a,b) => new Prisma.Decimal(b.amount).comparedTo(a.amount))])),
    totals: currencyList.map((currency) => ({ currency, gross: grossFor(currency).toString(), refunds: (refundTotals.get(currency) ?? new Prisma.Decimal(0)).toString(), reversals: (reversals.get(currency) ?? new Prisma.Decimal(0)).toString(), net: netFor(currency).toString() })),
    methods: [...methods.entries()].map(([method, count]) => ({ method, count })),
    attempts: { successful, failed, pending, total: attempts.length },
    pendingByMonth: months.map((month) => ({ month, count: monthlyPending.get(month) ?? 0 })),
  };
}
