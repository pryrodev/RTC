import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/postgresql/client";
import { calculateCollections, calculateOutstandingBalance, canAccessReport, csvCell, csvDocument, snapshotString, successfulAttemptDuplicates, uniqueCount } from "@/modules/reports/metrics";
import { createReportPdf } from "@/modules/reports/pdf";
import { reportFiltersSchema, kigaliDateBoundary, resolveReportRange } from "@/modules/reports/schema";

describe("report filters and Kigali calendar boundaries", () => {
  it("converts Kigali day boundaries to UTC using the Africa/Kigali timezone", () => {
    expect(kigaliDateBoundary("2026-01-01").toISOString()).toBe("2025-12-31T22:00:00.000Z");
    const range = resolveReportRange(reportFiltersSchema.parse({ preset: "custom", startDate: "2026-01-01", endDate: "2026-01-02" }), new Date("2026-01-05T12:00:00.000Z"));
    expect(range.from.toISOString()).toBe("2025-12-31T22:00:00.000Z");
    expect(range.to.toISOString()).toBe("2026-01-02T22:00:00.000Z");
  });

  it("accepts blank form values as omitted filters and validates custom date periods", () => {
    const parsed = reportFiltersSchema.parse({ section: "payments", startDate: "", endDate: "", borderPostId: "", registrationCountry: "", currency: "" });
    expect(parsed.section).toBe("payments");
    expect(parsed.borderPostId).toBeUndefined();
    expect(reportFiltersSchema.safeParse({ startDate: "2025-01-01", endDate: "2026-01-03", preset: "custom" }).success).toBe(false);
  });

  it("keeps dynamic report filters in the validated filter object", () => {
    const parsed = reportFiltersSchema.parse({ borderPostId: "00000000-0000-4000-8000-000000000001", operatorUserId: "00000000-0000-4000-8000-000000000002", categoryId: "00000000-0000-4000-8000-000000000003", currency: "rwf", movementDirection: "ENTRY", paymentStatus: "VERIFIED_PAID" });
    expect(parsed).toMatchObject({ borderPostId: "00000000-0000-4000-8000-000000000001", operatorUserId: "00000000-0000-4000-8000-000000000002", categoryId: "00000000-0000-4000-8000-000000000003", currency: "RWF", movementDirection: "ENTRY", paymentStatus: "VERIFIED_PAID" });
  });
});

describe("report metric helpers", () => {
  it("separates currencies and includes only provider verified successful transactions", () => {
    const collections = calculateCollections([
      { id: "pay-1", status: "VERIFIED_PAID", verificationStatus: "VERIFIED", confirmedAmount: new Prisma.Decimal("100.25"), confirmedCurrency: "USD", currency: "USD" },
      { id: "pay-2", status: "VERIFIED_PAID", verificationStatus: "PENDING", confirmedAmount: new Prisma.Decimal("999"), confirmedCurrency: "USD", currency: "USD" },
      { id: "pay-3", status: "REFUNDED", verificationStatus: "VERIFIED", confirmedAmount: new Prisma.Decimal("10"), confirmedCurrency: "USD", currency: "USD" },
      { id: "pay-4", status: "REVERSED", verificationStatus: "VERIFIED", confirmedAmount: new Prisma.Decimal("50"), confirmedCurrency: "RWF", currency: "RWF" },
      { id: "pay-5", status: "FAILED", verificationStatus: "VERIFIED", confirmedAmount: new Prisma.Decimal("500"), confirmedCurrency: "RWF", currency: "RWF" },
    ], [{ paymentAttemptId: "pay-1", amount: new Prisma.Decimal("25.25"), currency: "USD" }, { paymentAttemptId: "pay-4", amount: new Prisma.Decimal("50"), currency: "RWF" }]);
    expect(collections).toEqual([
      { currency: "RWF", gross: "50", refunds: "0", reversals: "50", net: "0" },
      { currency: "USD", gross: "110.25", refunds: "25.25", reversals: "0", net: "85" },
    ]);
  });

  it("returns an empty revenue result for an empty reporting period", () => {
    expect(calculateCollections([], [])).toEqual([]);
  });

  it("calculates balances with exact decimals and prevents negative outstanding totals", () => {
    const balance = calculateOutstandingBalance(new Prisma.Decimal("100.10"), new Prisma.Decimal("120.10"), new Prisma.Decimal("15"), new Prisma.Decimal("5"));
    expect(balance.settled.toString()).toBe("100.1");
    expect(balance.outstanding.toString()).toBe("0");
    const partial = calculateOutstandingBalance(new Prisma.Decimal("100"), new Prisma.Decimal("100"), new Prisma.Decimal("20"), new Prisma.Decimal("5"));
    expect(partial.outstanding.toString()).toBe("25");
  });

  it("counts distinct vehicles and duplicate successful assessment groups", () => {
    expect(uniqueCount(["vehicle-a", "vehicle-a", "vehicle-b"])).toBe(2);
    expect(successfulAttemptDuplicates([0, 1, 2, 3])).toBe(2);
  });

  it("uses saved operation snapshot values when they exist", () => {
    expect(snapshotString({ categoryName: "Historic category" }, "categoryName")).toBe("Historic category");
    expect(snapshotString({}, "categoryName")).toBeNull();
  });

  it("prevents CSV formula injection and handles embedded quotes", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell(" safe")).toBe("\" safe\"");
    expect(csvDocument(["Name"], [["+SUM(A1:A2)"]])).toContain("\"'+SUM(A1:A2)\"");
  });

  it("limits Finance users to finance reports and central admins to all report sections", () => {
    expect(canAccessReport("FINANCE", "revenue")).toBe(true);
    expect(canAccessReport("FINANCE", "operators")).toBe(false);
    expect(canAccessReport("CENTRAL_ADMIN", "operators")).toBe(true);
    expect(canAccessReport("BORDER_OPERATOR", "revenue")).toBe(false);
  });

  it("creates a paginated, structured PDF document with valid object offsets", () => {
    const pdf = new TextDecoder().decode(createReportPdf({
      title: "Border operations report",
      period: "2026-01-01 to 2026-01-31 (Africa/Kigali)",
      generatedAt: "Dec 14, 2026, 10:00 AM",
      generatedBy: "RTC Admin",
      filters: "Border: Rubavu; Country: Rwanda",
      currency: "RWF",
      summary: [{ label: "Operations", value: "120" }, { label: "Cleared", value: "96" }],
      columns: ["Reference", "Status"],
      rows: Array.from({ length: 100 }, (_, index) => [`OP-${index + 1}`, "CLEARED"]),
    }));
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("/BaseFont /Helvetica-Bold");
    expect(Number(pdf.match(/\/Count (\d+)/)?.[1])).toBeGreaterThan(1);
    const xrefOffset = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
    const xref = pdf.slice(xrefOffset).split("\n");
    const objectCount = Number(xref[1]?.split(" ")[1]);
    for (let id = 1; id < objectCount; id += 1) {
      const offset = Number(xref[id + 2]?.slice(0, 10));
      expect(pdf.slice(offset).startsWith(`${id} 0 obj`)).toBe(true);
    }
    expect(pdf.endsWith("%%EOF")).toBe(true);
  });
});
