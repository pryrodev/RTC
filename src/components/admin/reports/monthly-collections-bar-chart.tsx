"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

type MonthlyCollection = {
  month: string;
  amount: string;
};

const chartConfig = {
  amount: {
    label: "Verified collections",
    color: "var(--primary)",
  },
} satisfies ChartConfig;

function formatCurrency(amount: string, currency: string) {
  const [integer = "0", fraction] = amount.split(".");
  const decimal = fraction?.replace(/0+$/, "");
  const whole = BigInt(integer || "0").toLocaleString("en");
  return `${whole}${decimal ? `.${decimal}` : ""} ${currency}`;
}

function formatMonth(month: string, includeYear = false) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    ...(includeYear ? { year: "2-digit" as const } : {}),
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

export function MonthlyCollectionsBarChart({
  currency,
  rows,
}: {
  currency: string;
  rows: MonthlyCollection[];
}) {
  const chartData = rows.map((row) => ({
    ...row,
    visual: Number(row.amount),
  }));

  return (
    <ChartContainer
      aria-label={`Monthly verified collections in ${currency}`}
      className="h-64 w-full p-4"
      config={chartConfig}
    >
      <BarChart accessibilityLayer data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          axisLine={false}
          dataKey="month"
          tickLine={false}
          tickMargin={10}
          tickFormatter={(month: string) => formatMonth(month, rows.length > 6)}
        />
        <YAxis tickMargin={8} />
        <ChartTooltip
          content={(
            <ChartTooltipContent
              formatter={(_value, _name, item) => formatCurrency((item.payload as MonthlyCollection).amount, currency)}
              labelFormatter={(month) => formatMonth(String(month), true)}
            />
          )}
          cursor={false}
        />
        <Bar dataKey="visual" fill="var(--color-amount)" maxBarSize={56} radius={8} />
      </BarChart>
    </ChartContainer>
  );
}
