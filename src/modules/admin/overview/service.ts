import { DeviceStatus, Prisma, StaffRole } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { kigaliDate, kigaliDateBoundary } from "@/modules/reports/schema";

const paidStates = ["VERIFIED_PAID", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"] as const;

type DateRange = { from: Date; to: Date };
type CurrencyAmounts = Map<string, Prisma.Decimal>;
type ReversalRow = Awaited<ReturnType<typeof listReversals>>[number];

function addAmount(amounts: CurrencyAmounts, currency: string, amount: Prisma.Decimal) {
  const code = currency.toUpperCase();
  amounts.set(code, (amounts.get(code) ?? new Prisma.Decimal(0)).plus(amount));
}

function addMaps(target: CurrencyAmounts, source: CurrencyAmounts, multiplier = 1) {
  for (const [currency, amount] of source) {
    addAmount(target, currency, multiplier === 1 ? amount : amount.negated());
  }
}

async function paymentAmounts(range: DateRange) {
  const rows = await prisma.paymentAttempt.groupBy({
    by: ["confirmedCurrency", "currency"],
    where: {
      paidAt: { gte: range.from, lt: range.to },
      status: { in: [...paidStates] },
      verificationStatus: "VERIFIED",
      confirmedAmount: { not: null },
    },
    _sum: { confirmedAmount: true },
  });
  const amounts: CurrencyAmounts = new Map();
  for (const row of rows) {
    const amount = row._sum.confirmedAmount;
    if (amount) addAmount(amounts, row.confirmedCurrency ?? row.currency, amount);
  }
  return amounts;
}

async function refundAmounts(range: DateRange) {
  const rows = await prisma.paymentRefund.groupBy({
    by: ["currency"],
    where: {
      confirmedAt: { gte: range.from, lt: range.to },
      paymentAttempt: { is: { status: { not: "REVERSED" } } },
    },
    _sum: { amount: true },
  });
  const amounts: CurrencyAmounts = new Map();
  for (const row of rows) {
    if (row._sum.amount) addAmount(amounts, row.currency, row._sum.amount);
  }
  return amounts;
}

async function listReversals(range: DateRange) {
  return prisma.paymentVerification.findMany({
    where: {
      createdAt: { gte: range.from, lt: range.to },
      providerStatus: "REVERSED",
      verificationStatus: "VERIFIED",
      paymentAttempt: { is: { provider: "PESAPAL", status: "REVERSED" } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      paymentAttemptId: true,
      createdAt: true,
      amount: true,
      currency: true,
      paymentAttempt: {
        select: {
          confirmedAmount: true,
          confirmedCurrency: true,
          amount: true,
          currency: true,
        },
      },
    },
  });
}

function groupReversals(rows: ReversalRow[]) {
  const byMonth = new Map<string, CurrencyAmounts>();
  const total: CurrencyAmounts = new Map();
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.paymentAttemptId)) continue;
    seen.add(row.paymentAttemptId);
    const amount = row.amount ?? row.paymentAttempt.confirmedAmount ?? row.paymentAttempt.amount;
    const currency = row.currency ?? row.paymentAttempt.confirmedCurrency ?? row.paymentAttempt.currency;
    if (!amount || !currency) continue;
    const month = kigaliDate(row.createdAt).slice(0, 7);
    const monthAmounts = byMonth.get(month) ?? new Map<string, Prisma.Decimal>();
    addAmount(monthAmounts, currency, amount);
    addAmount(total, currency, amount);
    byMonth.set(month, monthAmounts);
  }
  return { byMonth, total };
}

function addNetMonth(gross: CurrencyAmounts, refunds: CurrencyAmounts, reversals: CurrencyAmounts) {
  const net = new Map(gross);
  addMaps(net, refunds, -1);
  addMaps(net, reversals, -1);
  return net;
}

function nextDate(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function monthRanges(year: number, month: number, rangeEnd: Date): Array<{ month: string; range: DateRange }> {
  return Array.from({ length: month }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, "0")}`;
    const from = kigaliDateBoundary(`${key}-01`);
    const naturalTo = kigaliDateBoundary(new Date(Date.UTC(year, index + 1, 1)).toISOString().slice(0, 10));
    return { month: key, range: { from, to: naturalTo < rangeEnd ? naturalTo : rangeEnd } };
  });
}

function percentChange(current: Prisma.Decimal, previous: Prisma.Decimal) {
  if (!previous.greaterThan(0)) return null;
  return current.minus(previous).dividedBy(previous).times(100).toDecimalPlaces(1).toString();
}

export async function getAdminOverview() {
  const now = new Date();
  const today = kigaliDate(now);
  const [yearValue, monthValue, dayValue] = today.split("-").map(Number);
  const year = yearValue;
  const currentYearStart = kigaliDateBoundary(`${year}-01-01`);
  const currentYearEnd = kigaliDateBoundary(nextDate(today));
  const currentMonths = monthRanges(year, monthValue, currentYearEnd);

  const previousYear = year - 1;
  const priorDay = Math.min(dayValue, new Date(Date.UTC(previousYear, monthValue, 0)).getUTCDate());
  const previousYearDate = `${previousYear}-${String(monthValue).padStart(2, "0")}-${String(priorDay).padStart(2, "0")}`;
  const previousYearRange = {
    from: kigaliDateBoundary(`${previousYear}-01-01`),
    to: kigaliDateBoundary(nextDate(previousYearDate)),
  };
  const previousDecemberRange = {
    from: kigaliDateBoundary(`${previousYear}-12-01`),
    to: kigaliDateBoundary(`${year}-01-01`),
  };

  const [activeBorderPosts, activeOperators, approvedDevices, enrolledDevices, monthlyData, currentReversalRows, previousPayments, previousRefunds, previousReversalRows, decemberPayments, decemberRefunds, decemberReversalRows] = await Promise.all([
    prisma.borderPost.count({ where: { active: true } }),
    prisma.staffProfile.count({ where: { active: true, role: StaffRole.BORDER_OPERATOR } }),
    prisma.device.count({ where: { status: DeviceStatus.APPROVED, borderPost: { active: true } } }),
    prisma.device.count({ where: { status: DeviceStatus.ENROLLED, borderPost: { active: true } } }),
    Promise.all(currentMonths.map(async ({ month, range }) => {
      const [gross, refunds] = await Promise.all([paymentAmounts(range), refundAmounts(range)]);
      return { month, gross, refunds };
    })),
    listReversals({ from: currentYearStart, to: currentYearEnd }),
    paymentAmounts(previousYearRange),
    refundAmounts(previousYearRange),
    listReversals(previousYearRange),
    paymentAmounts(previousDecemberRange),
    refundAmounts(previousDecemberRange),
    listReversals(previousDecemberRange),
  ]);

  const currentReversals = groupReversals(currentReversalRows);
  const previousReversals = groupReversals(previousReversalRows);
  const decemberReversals = groupReversals(decemberReversalRows);
  const monthlyNet = monthlyData.map(({ month, gross, refunds }) => ({
    month,
    amounts: addNetMonth(gross, refunds, currentReversals.byMonth.get(month) ?? new Map()),
  }));
  const currentTotals: CurrencyAmounts = new Map();
  for (const point of monthlyNet) addMaps(currentTotals, point.amounts);

  const previousTotals = addNetMonth(previousPayments, previousRefunds, previousReversals.total);
  const previousDecember = addNetMonth(decemberPayments, decemberRefunds, decemberReversals.total);
  const currencies = new Set([...currentTotals.keys(), ...previousTotals.keys(), ...previousDecember.keys()]);
  const currencyActivity = [...currencies].sort().map((currency) => {
    const total = currentTotals.get(currency) ?? new Prisma.Decimal(0);
    const previousTotal = previousTotals.get(currency) ?? new Prisma.Decimal(0);
    return {
      currency,
      total: total.toString(),
      previousTotal: previousTotal.toString(),
      changePercent: percentChange(total, previousTotal),
      months: monthlyNet.map((point, index) => {
        const amount = point.amounts.get(currency) ?? new Prisma.Decimal(0);
        const previousMonth = index > 0
          ? monthlyNet[index - 1]?.amounts.get(currency) ?? new Prisma.Decimal(0)
          : previousDecember.get(currency) ?? new Prisma.Decimal(0);
        return {
          month: point.month,
          amount: amount.toString(),
          previousMonthAmount: previousMonth.toString(),
          changePercent: percentChange(amount, previousMonth),
          isCurrentMonth: point.month === `${year}-${String(monthValue).padStart(2, "0")}`,
        };
      }),
    };
  });

  return {
    activeBorderPosts,
    activeOperators,
    approvedDevices,
    enrolledDevices,
    collectionActivity: { year, previousYear, currencies: currencyActivity },
  };
}
