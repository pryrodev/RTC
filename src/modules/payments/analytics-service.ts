import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";

const monthKey = (date: Date) => date.toISOString().slice(0, 7);
const decimalMap = () => new Map<string, Prisma.Decimal>();
function add(map: Map<string, Prisma.Decimal>, key: string, amount: Prisma.Decimal) { map.set(key, (map.get(key) ?? new Prisma.Decimal(0)).plus(amount)); }
export async function getPaymentAnalytics() {
  const start = new Date(); start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0); start.setUTCMonth(start.getUTCMonth() - 11);
  const [attempts, confirmedRefunds] = await Promise.all([
    prisma.paymentAttempt.findMany({ where: { createdAt: { gte: start } }, orderBy: { createdAt: "asc" }, select: {
      status: true, channel: true, currency: true, amount: true, confirmedAmount: true, confirmedCurrency: true, createdAt: true, paidAt: true,
      assessment: { select: { operation: { select: { borderPost: { select: { name: true } }, vehicle: { select: { category: { select: { name: true } } } } } } } },
    } }),
    prisma.paymentRefund.findMany({ where: { confirmedAt: { gte: start } }, select: { amount: true, currency: true, confirmedAt: true } }),
  ]);
  const months = Array.from({ length: 12 }, (_, index) => { const date = new Date(start); date.setUTCMonth(start.getUTCMonth() + index); return monthKey(date); });
  const revenueByCurrency = new Map<string, Map<string, Prisma.Decimal>>();
  const borderRevenue = new Map<string, Prisma.Decimal>(); const categoryRevenue = new Map<string, Prisma.Decimal>();
  const methods = new Map<string, number>(); const monthlyPending = new Map<string, number>();
  const currencies = new Set<string>();
  let successful = 0; let failed = 0; let pending = 0;
  const reversals = decimalMap();
  for (const attempt of attempts) {
    const currency = attempt.confirmedCurrency?.toUpperCase() ?? attempt.currency.toUpperCase();
    currencies.add(currency);
    if (["CREATED", "PENDING", "PROCESSING"].includes(attempt.status)) { pending += 1; monthlyPending.set(monthKey(attempt.createdAt), (monthlyPending.get(monthKey(attempt.createdAt)) ?? 0) + 1); }
    if (["FAILED", "EXPIRED", "CANCELLED"].includes(attempt.status)) failed += 1;
    if (attempt.status === "VERIFIED_PAID") successful += 1;
    if (["VERIFIED_PAID", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(attempt.status) && attempt.confirmedAmount) {
      const amount = new Prisma.Decimal(attempt.confirmedAmount);
      const monthly = revenueByCurrency.get(currency) ?? decimalMap();
      add(monthly, monthKey(attempt.paidAt ?? attempt.createdAt), amount); revenueByCurrency.set(currency, monthly);
      const border = attempt.assessment.operation?.borderPost.name ?? "Unknown border";
      const category = attempt.assessment.operation?.vehicle.category.name ?? "Unknown category";
      add(borderRevenue, `${currency}|${border}`, amount); add(categoryRevenue, `${currency}|${category}`, amount);
      if (attempt.status === "REVERSED") add(reversals, currency, amount);
    }
    const method = attempt.channel ?? "Not reported"; methods.set(method, (methods.get(method) ?? 0) + 1);
  }
  const refundTotals = decimalMap();
  for (const refund of confirmedRefunds) { currencies.add(refund.currency.toUpperCase()); add(refundTotals, refund.currency.toUpperCase(), refund.amount); }
  for (const currency of currencies) { if (!refundTotals.has(currency)) refundTotals.set(currency, new Prisma.Decimal(0)); if (!reversals.has(currency)) reversals.set(currency, new Prisma.Decimal(0)); }
  const netCollections = new Map<string, Prisma.Decimal>();
  for (const currency of currencies) {
    const gross = [...(revenueByCurrency.get(currency)?.values() ?? [])].reduce((sum, item) => sum.plus(item), new Prisma.Decimal(0));
    netCollections.set(currency, gross.minus(refundTotals.get(currency) ?? 0).minus(reversals.get(currency) ?? 0));
  }
  const currencyList = [...currencies].sort();
  return {
    months,
    revenue: Object.fromEntries(currencyList.map((currency) => [currency, Object.fromEntries(months.map((month) => [month, revenueByCurrency.get(currency)?.get(month)?.toString() ?? "0"]))])),
    borderRevenue: Object.fromEntries(currencyList.map((currency) => [currency, [...borderRevenue].filter(([key]) => key.startsWith(`${currency}|`)).map(([key, amount]) => ({ label: key.slice(currency.length + 1), amount: amount.toString() })).sort((a,b) => new Prisma.Decimal(b.amount).comparedTo(a.amount))])),
    categoryRevenue: Object.fromEntries(currencyList.map((currency) => [currency, [...categoryRevenue].filter(([key]) => key.startsWith(`${currency}|`)).map(([key, amount]) => ({ label: key.slice(currency.length + 1), amount: amount.toString() })).sort((a,b) => new Prisma.Decimal(b.amount).comparedTo(a.amount))])),
    totals: currencyList.map((currency) => ({ currency, gross: [...(revenueByCurrency.get(currency)?.values() ?? [])].reduce((sum,item)=>sum.plus(item),new Prisma.Decimal(0)).toString(), refunds: (refundTotals.get(currency) ?? new Prisma.Decimal(0)).toString(), reversals: (reversals.get(currency) ?? new Prisma.Decimal(0)).toString(), net: (netCollections.get(currency) ?? new Prisma.Decimal(0)).toString() })),
    methods: [...methods.entries()].map(([method, count]) => ({ method, count })),
    attempts: { successful, failed, pending, total: attempts.length },
    pendingByMonth: months.map((month) => ({ month, count: monthlyPending.get(month) ?? 0 })),
  };
}
