import { z } from "zod";

const optional = <T extends z.ZodType>(schema: T) => z.preprocess((value) => value === "" ? undefined : value, schema.optional());

export const reportSections = [
  "overview", "revenue", "operations", "categories", "borders", "operators",
  "payments", "outstanding", "exemptions", "reconciliation",
] as const;

export const reportFiltersSchema = z.object({
  section: z.enum(reportSections).default("overview"),
  startDate: optional(z.iso.date()),
  endDate: optional(z.iso.date()),
  preset: z.enum(["7d", "30d", "90d", "12m", "custom"]).default("30d"),
  borderPostId: optional(z.uuid()),
  groupId: optional(z.uuid()),
  categoryId: optional(z.uuid()),
  registrationCountry: optional(z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/)),
  movementDirection: optional(z.enum(["ENTRY", "EXIT"])),
  operatorUserId: optional(z.uuid()),
  taxTypeCode: optional(z.string().trim().toUpperCase().max(32)),
  currency: optional(z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/)),
  paymentMethod: optional(z.string().trim().max(40)),
  paymentStatus: optional(z.enum(["CREATED", "PENDING", "PROCESSING", "VERIFIED_PAID", "FAILED", "EXPIRED", "CANCELLED", "REVIEW_REQUIRED", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"])),
  operationStatus: optional(z.enum(["INITIATED", "VEHICLE_VERIFIED", "EXIT_RECORDED", "ASSESSED", "AWAITING_PAYMENT", "UNDER_REVIEW", "READY_FOR_CLEARANCE", "RTC_RELEASED", "CLEARED", "CANCELLED"])),
}).superRefine((filters, context) => {
  if (filters.startDate && filters.endDate && filters.endDate < filters.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "End date must not come before the start date." });
  }
  if (filters.startDate && filters.endDate) {
    const days = (Date.parse(`${filters.endDate}T00:00:00Z`) - Date.parse(`${filters.startDate}T00:00:00Z`)) / 86_400_000;
    if (days > 365) context.addIssue({ code: "custom", path: ["endDate"], message: "Choose a reporting period of 366 days or less." });
  }
});

export type ReportFilters = z.infer<typeof reportFiltersSchema>;

export function kigaliDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Convert a Kigali calendar date to its UTC instant, using IANA timezone data. */
export function kigaliDateBoundary(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const desired = Date.UTC(year, month - 1, day);
  let guess = desired;
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = formatter.formatToParts(new Date(guess));
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
    const represented = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
    guess += desired - represented;
  }
  return new Date(guess);
}

export function resolveReportRange(filters: ReportFilters, now = new Date()) {
  const today = kigaliDate(now);
  if (filters.preset !== "custom" && !filters.startDate && !filters.endDate) {
    const day = Date.parse(`${today}T00:00:00Z`);
    const days = filters.preset === "7d" ? 6 : filters.preset === "90d" ? 89 : filters.preset === "12m" ? 364 : 29;
    const startDate = new Date(day - days * 86_400_000).toISOString().slice(0, 10);
    return { startDate, endDate: today, from: kigaliDateBoundary(startDate), to: kigaliDateBoundary(addCalendarDays(today, 1)) };
  }
  const startDate = filters.startDate ?? today;
  const endDate = filters.endDate ?? today;
  return { startDate, endDate, from: kigaliDateBoundary(startDate), to: kigaliDateBoundary(addCalendarDays(endDate, 1)) };
}

function addCalendarDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
