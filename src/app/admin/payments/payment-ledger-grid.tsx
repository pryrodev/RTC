"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, Printer } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState, SortingState, Updater } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/reui/badge";
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import { prefetchAdminPaymentDetail } from "@/features/admin/payments/hooks/use-admin-payment-detail";
import PaymentDetailSheet from "./payment-detail-sheet";

export type PaymentLedgerRow = {
  id: string;
  internalReference: string;
  merchantReference: string;
  operationReference: string;
  plate: string;
  border: string;
  operator: string;
  amount: string;
  currency: string;
  expectedAmount: string | null;
  expectedCurrency: string;
  method: string;
  provider: string;
  status: string;
  createdAt: string;
  hasReceipt: boolean;
};

function money(amount: string, currency: string) {
  const [integer, fraction] = amount.split(".");
  const grouped = new Intl.NumberFormat("en").format(BigInt(integer || "0"));
  const exactFraction = fraction?.replace(/0+$/, "");
  return `${grouped}${exactFraction ? `.${exactFraction}` : ""} ${currency}`;
}

function statusVariant(status: string) {
  if (status === "VERIFIED_PAID") return "success-light" as const;
  if (["FAILED", "EXPIRED", "CANCELLED", "REVERSED"].includes(status)) return "destructive-light" as const;
  if (["PENDING", "PROCESSING", "CREATED"].includes(status)) return "warning-light" as const;
  return "outline" as const;
}

function resolveUpdater<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === "function" ? (updater as (value: T) => T)(previous) : updater;
}

const sortColumnByField: Record<string, string> = { operation: "operationReference", border: "border", channel: "method" };
const sortFieldByColumn: Record<string, string> = { operationReference: "operation", border: "border", method: "channel" };

export default function PaymentLedgerGrid({
  rows,
  total,
  page,
  pageSize,
  initialSelectedPaymentId,
}: {
  rows: PaymentLedgerRow[];
  total: number;
  page: number;
  pageSize: number;
  initialSelectedPaymentId?: string;
}) {
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(initialSelectedPaymentId || null);
  const [selectedPaymentRow, setSelectedPaymentRow] = useState<PaymentLedgerRow | null>(() => rows.find((row) => row.id === initialSelectedPaymentId) ?? null);
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const pagination = useMemo<PaginationState>(() => ({ pageIndex: page - 1, pageSize }), [page, pageSize]);
  const currentSort = searchParams.get("sort") || "createdAt";
  const currentDirection = searchParams.get("direction") === "asc" ? "asc" : "desc";
  const sorting = useMemo<SortingState>(() => [{ id: sortColumnByField[currentSort] ?? currentSort, desc: currentDirection === "desc" }], [currentSort, currentDirection]);
  const columnPinning = useMemo(() => ({ start: [] as string[], end: ["actions"] }), []);

  function replaceQuery(updates: Record<string, string>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) next.set(key, value);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const columns = useMemo<ColumnDef<DataGridFeatures, PaymentLedgerRow>[]>(() => [
    {
      accessorKey: "merchantReference",
      header: ({ column }) => <DataGridColumnHeader title="Payment reference" column={column} />,
      size: 190,
      minSize: 170,
      maxSize: 230,
      cell: ({ row }) => <div className="flex min-w-0 flex-col gap-0.5"><span className="block max-w-full truncate font-medium" title={row.original.internalReference}>{row.original.internalReference}</span><span className="block max-w-full truncate font-mono text-xs text-muted-foreground" title={row.original.merchantReference}>{row.original.merchantReference}</span></div>,
      meta: { headerTitle: "Payment reference", skeleton: <span className="block h-4 w-32" /> },
    },
    {
      accessorKey: "operationReference",
      header: ({ column }) => <DataGridColumnHeader title="Operation / vehicle" column={column} />,
      size: 170,
      minSize: 150,
      maxSize: 210,
      cell: ({ row }) => <div className="flex min-w-0 flex-col gap-0.5"><span className="block max-w-full truncate font-medium" title={row.original.operationReference}>{row.original.operationReference}</span><span className="block max-w-full truncate text-xs text-muted-foreground" title={row.original.plate}>{row.original.plate}</span></div>,
      meta: { headerTitle: "Operation / vehicle", skeleton: <span className="block h-4 w-28" /> },
    },
    {
      accessorKey: "border",
      header: ({ column }) => <DataGridColumnHeader title="Border / operator" column={column} />,
      size: 145,
      minSize: 125,
      maxSize: 190,
      cell: ({ row }) => <div className="flex min-w-0 flex-col gap-0.5"><span className="block max-w-full truncate" title={row.original.border}>{row.original.border}</span><span className="block max-w-full truncate text-xs text-muted-foreground" title={row.original.operator}>{row.original.operator}</span></div>,
      meta: { headerTitle: "Border / operator", skeleton: <span className="block h-4 w-28" /> },
    },
    {
      accessorKey: "amount",
      header: ({ column }) => <DataGridColumnHeader title="Amount" column={column} />,
      size: 140,
      minSize: 125,
      maxSize: 180,
      cell: ({ row }) => <div className="min-w-0 max-w-full font-medium tabular-nums"><span className="block truncate whitespace-nowrap" title={money(row.original.amount, row.original.currency)}>{money(row.original.amount, row.original.currency)}</span>{row.original.expectedAmount ? <span className="mt-0.5 block truncate whitespace-nowrap text-xs font-normal text-muted-foreground" title={`Expected ${money(row.original.expectedAmount, row.original.expectedCurrency)}`}>Expected {money(row.original.expectedAmount, row.original.expectedCurrency)}</span> : null}</div>,
      meta: { headerTitle: "Amount", headerClassName: "text-end [&>div]:justify-end", cellClassName: "text-end tabular-nums", skeleton: <span className="ml-auto block h-4 w-20" /> },
    },
    {
      accessorKey: "method",
      header: ({ column }) => <DataGridColumnHeader title="Payment route" column={column} />,
      size: 130,
      minSize: 115,
      maxSize: 170,
      cell: ({ row }) => <div className="flex min-w-0 flex-col gap-0.5"><span className="block max-w-full truncate" title={row.original.method}>{row.original.method}</span><span className="block max-w-full truncate text-xs text-muted-foreground" title={`via ${row.original.provider}`}>via {row.original.provider}</span></div>,
      meta: { headerTitle: "Payment route", skeleton: <span className="block h-4 w-20" /> },
    },
    {
      accessorKey: "status",
      header: ({ column }) => <DataGridColumnHeader title="Payment status" column={column} />,
      size: 145,
      minSize: 125,
      maxSize: 170,
      cell: ({ row }) => <Badge className="max-w-full truncate" title={row.original.status.replaceAll("_", " ")} variant={statusVariant(row.original.status)}>{row.original.status.replaceAll("_", " ")}</Badge>,
      meta: { headerTitle: "Payment status", skeleton: <span className="block h-5 w-24" /> },
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => <DataGridColumnHeader title="Created" column={column} />,
      size: 200,
      minSize: 180,
      maxSize: 240,
      cell: ({ row }) => <time className="whitespace-nowrap text-muted-foreground" dateTime={row.original.createdAt}>{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.original.createdAt))}</time>,
      meta: { headerTitle: "Created", skeleton: <span className="block h-4 w-24" /> },
    },
    {
      id: "actions",
      header: "Actions",
      size: 104,
      minSize: 104,
      maxSize: 104,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            aria-label={`View payment ${row.original.internalReference}`}
            onClick={() => { setSelectedPaymentRow(row.original); setSelectedPaymentId(row.original.id); }}
            onFocus={() => { void prefetchAdminPaymentDetail(queryClient, row.original.id); }}
            onPointerEnter={() => { void prefetchAdminPaymentDetail(queryClient, row.original.id); }}
            size="icon-lg"
            title="View payment"
            type="button"
            variant="outline"
          >
            <Eye aria-hidden="true" className="size-5" />
          </Button>
          {row.original.hasReceipt ? (
            <Button
              nativeButton={false}
              render={<a aria-label={`Print receipt for ${row.original.internalReference}`} href={`/api/admin/payments/${row.original.id}/receipt`} rel="noopener noreferrer" target="_blank" title="Print receipt" />}
              size="icon-lg"
              variant="outline"
            >
              <Printer aria-hidden="true" className="size-5" />
            </Button>
          ) : (
            <Button aria-label="Receipt not available" disabled size="icon-lg" title="Receipt not available" type="button" variant="outline">
              <Printer aria-hidden="true" className="size-5" />
            </Button>
          )}
        </div>
      ),
      meta: { headerTitle: "Actions", headerClassName: "text-end [&>div]:justify-end", cellClassName: "text-end", skeleton: <span className="ml-auto block h-7 w-16" /> },
    },
  ], [queryClient]);

  const table = useTable({
    features: dataGridFeatures,
    data: rows,
    columns,
    getRowId: (row) => row.id,
    manualPagination: true,
    manualSorting: true,
    rowCount: total,
    state: { pagination, sorting, columnPinning },
    onPaginationChange: (updater) => {
      const next = resolveUpdater(updater, pagination);
      replaceQuery({ page: String(next.pageIndex + 1), pageSize: String(next.pageSize) });
    },
    onSortingChange: (updater) => {
      const next = resolveUpdater(updater, sorting);
      const column = next[0]?.id ?? "createdAt";
      const sort = sortFieldByColumn[column] ?? column;
      replaceQuery({ sort, direction: next[0]?.desc ? "desc" : "asc", page: "1" });
    },
  });

  return <DataGrid
    className="min-w-0"
    emptyMessage={<div className="px-4 py-12 text-center"><p className="text-sm font-medium">No payments match these filters</p><p className="mt-1 text-sm text-muted-foreground">Provider transactions appear after an operator starts checkout.</p></div>}
    recordCount={total}
    table={table}
    tableLayout={{ dense: true, headerBackground: true, rowBorder: true, headerSticky: true, columnsPinnable: true }}
    tableClassNames={{ base: "min-w-[1120px]", bodyRow: "[&>td]:py-3" }}
  >
    <DataGridScrollArea orientation="horizontal">
      <DataGridTable />
    </DataGridScrollArea>
    <DataGridPagination className="px-3" sizes={[20, 50, 100]} />
    <PaymentDetailSheet onOpenChange={(open) => {
      if (open) return;
      setSelectedPaymentId(null);
      setSelectedPaymentRow(null);
      if (searchParams.has("paymentId")) {
        const next = new URLSearchParams(searchParams.toString());
        next.delete("paymentId");
        router.replace(`${pathname}${next.size ? `?${next.toString()}` : ""}`, { scroll: false });
      }
    }} initialPayment={selectedPaymentRow} paymentId={selectedPaymentId} />
  </DataGrid>;
}
