"use client";

import { useState, type SVGProps } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Bar, BarChart, XAxis } from "recharts";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

type MonthlyAmount = {
  month: string;
  amount: string;
  previousMonthAmount: string;
  changePercent: string | null;
  isCurrentMonth: boolean;
};

type CurrencyActivity = {
  currency: string;
  total: string;
  previousTotal: string;
  changePercent: string | null;
  months: MonthlyAmount[];
};

type AnimatedBarProps = SVGProps<SVGSVGElement> & {
  activeIndex?: number | null;
  index?: number;
  setActiveIndex: (index: number | null) => void;
};

function formatAmount(value: string, currency: string) {
  const negative = value.startsWith("-");
  const [whole = "0", fraction] = (negative ? value.slice(1) : value).split(".");
  const decimal = fraction?.replace(/0+$/, "");
  return `${negative ? "−" : ""}${BigInt(whole || "0").toLocaleString("en")}${decimal ? `.${decimal}` : ""} ${currency}`;
}

function formatMonth(value: string, style: "short" | "long" = "short") {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    month: style,
    ...(style === "long" ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function AnimatedBar({ activeIndex, index, setActiveIndex, fill, x, y, width, height }: AnimatedBarProps) {
  const reduceMotion = useReducedMotion();
  const active = index === activeIndex;

  return (
    <g onMouseEnter={() => setActiveIndex(index ?? null)}>
      <motion.rect
        animate={{ scaleX: reduceMotion || active ? 1 : 0.82, opacity: activeIndex === null || active ? 1 : 0.7 }}
        initial={false}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
        transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
        x={x}
        y={y}
        width={width}
        height={height}
        fill={fill}
        rx={3}
      />
    </g>
  );
}

const chartConfig = {
  value: { label: "Net verified collections", color: "var(--primary)" },
} satisfies ChartConfig;

function TrendBadge({ value, label }: { value: string | null; label: string }) {
  if (value === null) {
    return <Badge aria-label={label} className="gap-1.5" variant="info-light">{label}</Badge>;
  }
  const numericValue = Number(value);
  const positive = numericValue >= 0;
  const Icon = positive ? ArrowUpRight : ArrowDownRight;
  return (
    <Badge
      aria-label={`${Math.abs(numericValue).toFixed(1)} percent ${positive ? "increase" : "decrease"} ${label}`}
      className="gap-1"
      title={label}
      variant={positive ? "success-light" : "destructive-light"}
    >
      <Icon aria-hidden="true" />
      {positive ? "+" : "−"}{Math.abs(numericValue).toFixed(1)}%
    </Badge>
  );
}

function CurrencyChart({ activity, year, previousYear }: { activity: CurrencyActivity; year: number; previousYear: number }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();
  const activeMonth = activeIndex === null ? undefined : activity.months[activeIndex];
  const shownAmount = activeMonth?.amount ?? activity.total;
  const label = activeMonth ? formatMonth(activeMonth.month, "long") : "Year to date";
  const trendLabel = activeMonth
    ? activeMonth.isCurrentMonth
      ? "Month in progress"
      : `vs ${formatMonth(activity.months[activeIndex! - 1]?.month ?? `${previousYear}-12`)} ${activeIndex === 0 ? previousYear : year}`
    : `vs same period in ${previousYear}`;
  const trendValue = activeMonth?.isCurrentMonth
    ? null
    : activeMonth ? activeMonth.changePercent : activity.changePercent;
  const displayedTrendLabel = trendValue === null && !activeMonth?.isCurrentMonth
    ? "No prior-period baseline"
    : trendLabel;
  const values = activity.months.map((point) => ({
    ...point,
    visual: Number(point.amount),
  }));

  return (
    <Frame aria-label={`Collections in ${activity.currency}`} spacing="sm">
      <FrameHeader className="gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <FrameTitle>Net verified collections · {activity.currency}</FrameTitle>
            <FrameDescription>After confirmed refunds and reversals · {year}</FrameDescription>
          </div>
          <div aria-live="polite" className="flex min-w-0 shrink-0 flex-col items-end gap-1 text-right" key={`${label}:${shownAmount}`}>
            <motion.span
              animate={{ opacity: 1, y: 0 }}
              initial={false}
              key={shownAmount}
              transition={{ duration: reduceMotion ? 0 : 0.16 }}
              className="text-lg font-semibold tabular-nums text-foreground sm:text-xl"
            >
              {formatAmount(shownAmount, activity.currency)}
            </motion.span>
            <span className="text-xs text-muted-foreground">{label}</span>
            <TrendBadge label={displayedTrendLabel} value={trendValue} />
          </div>
        </div>
      </FrameHeader>
      <FramePanel className="min-h-56 px-2 pb-3 pt-2 sm:px-4">
        <ChartContainer
          aria-label={`Monthly net verified collections in ${activity.currency} for ${year}`}
          className="h-48 w-full"
          config={chartConfig}
        >
          <BarChart
            accessibilityLayer
            data={values}
            margin={{ top: 14, right: 4, bottom: 0, left: 4 }}
            onMouseMove={(state) => {
              const index = state.activeTooltipIndex;
              setActiveIndex(typeof index === "number" ? index : null);
            }}
            onMouseLeave={() => setActiveIndex(null)}
          >
            <XAxis
              axisLine={false}
              dataKey="month"
              interval="preserveStartEnd"
              tickLine={false}
              tickMargin={8}
              tickFormatter={(month: string) => formatMonth(month)}
            />
            <ChartTooltip
              content={(
                <ChartTooltipContent
                  formatter={(_value, _name, item) => {
                    const point = item.payload as MonthlyAmount;
                    return <span className="font-medium text-foreground">{formatAmount(point.amount, activity.currency)}</span>;
                  }}
                  labelFormatter={(month) => formatMonth(String(month), "long")}
                />
              )}
              cursor={false}
            />
            <Bar
              dataKey="visual"
              fill="var(--color-value)"
              maxBarSize={32}
              shape={<AnimatedBar activeIndex={activeIndex} setActiveIndex={setActiveIndex} />}
            />
          </BarChart>
        </ChartContainer>
      </FramePanel>
    </Frame>
  );
}

export function MonthlyCollectionsChart({
  year,
  previousYear,
  currencies,
}: {
  year: number;
  previousYear: number;
  currencies: CurrencyActivity[];
}) {
  if (!currencies.length) {
    return (
      <Frame aria-label="Collections overview" spacing="sm">
        <FrameHeader>
          <FrameTitle>Collections</FrameTitle>
          <FrameDescription>Verified payment activity across all border posts · {year}</FrameDescription>
        </FrameHeader>
        <FramePanel className="flex min-h-64 items-center justify-center px-6 text-center">
          <p className="text-sm text-muted-foreground">Verified collections will appear here when a payment is recorded.</p>
        </FramePanel>
      </Frame>
    );
  }

  return (
    <div aria-label="Collections by currency" className="grid min-w-0 gap-4">
      {currencies.map((activity) => (
        <CurrencyChart activity={activity} key={activity.currency} previousYear={previousYear} year={year} />
      ))}
    </div>
  );
}
