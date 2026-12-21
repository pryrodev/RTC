"use client";

import { useState, type SVGProps } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Banknote } from "lucide-react";
import { Bar, BarChart, XAxis } from "recharts";
import { StatCardCell } from "@/components/reui/stat-card";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

export type BorderPaymentActivity = {
  year: number;
  points: Array<{
    month: string;
    count: number;
    amountsByCurrency: Array<{ currency: string; amount: string }>;
  }>;
  totalsByCurrency: Array<{ currency: string; amount: string }>;
};

type Props = {
  borderName: string;
  activity: BorderPaymentActivity | null;
  onRetry?: () => void;
};

type AnimatedBarProps = SVGProps<SVGSVGElement> & {
  activeIndex?: number;
  index?: number;
  setActiveIndex: (index?: number) => void;
  value?: number | string;
};

const chartConfig = {
  count: { label: "Receipts", color: "var(--primary)" },
} satisfies ChartConfig;

function formatCurrencyExact(amount: string, currency: string) {
  const [whole = "0", fraction] = amount.split(".");
  const groupedWhole = BigInt(whole).toLocaleString("en");
  const trimmedFraction = fraction?.replace(/0+$/, "");
  return `${groupedWhole}${trimmedFraction ? `.${trimmedFraction}` : ""} ${currency}`;
}

function formatMonth(month: string, style: "short" | "long" = "long") {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    month: style,
    year: style === "long" ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}

function AnimatedBar({ activeIndex, index, setActiveIndex, value, fill, x, y, width, height }: AnimatedBarProps) {
  const reduceMotion = useReducedMotion();
  const isActive = index === activeIndex;
  const xPosition = Number(x ?? 0);
  const barWidth = Number(width ?? 0);
  const barY = Number(y ?? 0);

  return (
    <g onMouseEnter={() => setActiveIndex(index)}>
      <motion.rect
        animate={{
          scaleX: reduceMotion ? 1 : isActive ? 1 : 0.78,
          opacity: isActive ? 1 : 0.82,
        }}
        initial={false}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
        transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
        x={x}
        y={y}
        width={width}
        height={height}
        fill={fill}
        rx={3}
      />
      <AnimatePresence initial={false}>
        {isActive ? (
          <motion.text
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            key={index}
            transition={{ duration: 0.15 }}
            className="font-mono text-[10px] font-medium"
            x={xPosition + barWidth / 2}
            y={barY - 4}
            textAnchor="middle"
            fill="var(--foreground)"
          >
            {value}
          </motion.text>
        ) : null}
      </AnimatePresence>
    </g>
  );
}

export function BorderPaymentChart({ borderName, activity, onRetry }: Props) {
  const [activeIndex, setActiveIndex] = useState<number>();
  const activePoint = activeIndex === undefined || !activity ? undefined : activity.points[activeIndex];
  const amounts = activePoint?.amountsByCurrency ?? activity?.totalsByCurrency ?? [];
  const hasPayments = activity?.points.some((point) => point.count > 0) ?? false;
  const summaryLabel = activePoint ? formatMonth(activePoint.month) : "Year total";
  const summaryKey = `${summaryLabel}:${amounts.map((item) => `${item.currency}-${item.amount}`).join("|")}`;

  return (
    <StatCardCell className="justify-start gap-2">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-sm font-medium text-foreground">Border collections</p>
          <p className="truncate text-xs text-muted-foreground" title={activity ? `${borderName} · ${activity.year}` : borderName}>{borderName}{activity ? ` · ${activity.year}` : ""}</p>
        </div>
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground">
          <Banknote className="size-4" />
        </span>
      </div>

      <div className="flex min-w-0 items-start justify-between gap-2">
        <p className="shrink-0 text-xs text-muted-foreground">{summaryLabel}</p>
        <motion.div
          aria-live="polite"
          className="flex min-w-0 flex-col items-end text-right text-xs font-semibold tabular-nums text-foreground"
          key={summaryKey}
          animate={{ opacity: 1 }}
          initial={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          {amounts.length ? amounts.map((item) => (
            <span className="truncate" key={item.currency} title={formatCurrencyExact(item.amount, item.currency)}>
              {formatCurrencyExact(item.amount, item.currency)}
            </span>
          )) : <span>{!activity ? "Unavailable" : activePoint ? "No receipts" : "No verified collections"}</span>}
        </motion.div>
      </div>

      {!activity ? (
        <div className="flex min-h-16 flex-col items-start justify-center gap-2" role="alert">
          <p className="text-xs text-muted-foreground">Payment activity could not be loaded.</p>
          <Button onClick={onRetry} size="xs" type="button" variant="outline">Retry</Button>
        </div>
      ) : hasPayments ? (
        <ChartContainer aria-label={`Monthly verified receipt activity at ${borderName} for ${activity.year}`} className="aspect-auto h-20 min-w-0 w-full" config={chartConfig}>
          <BarChart
            accessibilityLayer
            data={activity.points}
            margin={{ top: 14, right: 2, bottom: 0, left: 2 }}
            onMouseLeave={() => setActiveIndex(undefined)}
          >
            <XAxis
              axisLine={false}
              dataKey="month"
              interval={0}
              tick={{ fontSize: 9 }}
              tickFormatter={(month: string) => formatMonth(month, "short")}
              tickLine={false}
              tickMargin={2}
            />
            <ChartTooltip
              cursor={false}
              content={(
                <ChartTooltipContent
                  formatter={(value) => <span className="font-medium text-foreground">{Number(value).toLocaleString()} receipts</span>}
                  labelFormatter={(month) => formatMonth(String(month))}
                />
              )}
            />
            <Bar
              dataKey="count"
              fill="var(--color-count)"
              maxBarSize={16}
              shape={<AnimatedBar activeIndex={activeIndex} setActiveIndex={setActiveIndex} />}
            />
          </BarChart>
        </ChartContainer>
      ) : (
        <div className="flex h-20 items-center justify-center text-center text-xs text-muted-foreground">
          No verified receipts this year
        </div>
      )}
    </StatCardCell>
  );
}
