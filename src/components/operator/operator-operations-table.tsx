"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState } from "@tanstack/react-table";
import { Badge } from "@/components/reui/badge";
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

export type OperatorOperationTableRow = {
  id: string;
  reference: string;
  movementDirection: string;
  status: string;
  isLatestVehicleMovement?: boolean;
  crossingConfirmedAt?: string | null;
  paymentStatus?: string;
  createdAt: string;
  vehicle: { normalizedPlate: string; issuingCountry: string };
};

type Props = {
  rows: OperatorOperationTableRow[];
  showPaymentStatus?: boolean;
  resumeLabel?: string;
  pagination?: boolean;
};

type PageItem = number | "ellipsis-start" | "ellipsis-end";

function getPageItems(pageIndex: number, pageCount: number): PageItem[] {
  if (pageCount <= 5) return Array.from({ length: pageCount }, (_, index) => index);
  if (pageIndex <= 2) return [0, 1, 2, 3, "ellipsis-end", pageCount - 1];
  if (pageIndex >= pageCount - 3) return [0, "ellipsis-start", pageCount - 4, pageCount - 3, pageCount - 2, pageCount - 1];
  return [0, "ellipsis-start", pageIndex - 1, pageIndex, pageIndex + 1, "ellipsis-end", pageCount - 1];
}

function operationStatusLabel(status: string) {
  if (status === "EXIT_RECORDED") return "Exit movement recorded";
  if (status === "READY_FOR_CLEARANCE") return "Payment complete";
  if (status === "RTC_RELEASED") return "Legacy release record";
  if (status === "CLEARED") return "Cleared";
  if (status === "UNDER_REVIEW") return "Fee needs review";
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusVariant(status: string) {
  if (status === "READY_FOR_CLEARANCE" || status === "RTC_RELEASED" || status === "CLEARED" || status === "EXIT_RECORDED") return "success-light" as const;
  if (status === "UNDER_REVIEW") return "warning-light" as const;
  if (status === "CANCELLED") return "destructive-light" as const;
  return "primary-light" as const;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Kigali",
  }).format(new Date(value));
}

export function OperatorOperationsTable({ rows, showPaymentStatus = false, resumeLabel = "Resume", pagination = true }: Props) {
  const [page, setPage] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const pageCount = Math.max(1, Math.ceil(rows.length / page.pageSize));
  const paginationState = { ...page, pageIndex: Math.min(page.pageIndex, pageCount - 1) };
  const columns = useMemo<ColumnDef<DataGridFeatures, OperatorOperationTableRow>[]>(() => [
    {
      accessorKey: "vehicle",
      header: "Vehicle",
      size: 155,
      minSize: 140,
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-mono font-semibold text-foreground">{row.original.vehicle.normalizedPlate}</span>
          <span className="text-xs text-muted-foreground">{row.original.vehicle.issuingCountry}</span>
        </div>
      ),
      meta: { headerTitle: "Vehicle" },
    },
    {
      accessorKey: "reference",
      header: "Operation",
      size: 245,
      minSize: 210,
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-medium" title={row.original.reference}>{row.original.reference}</span>
          <span className="text-xs text-muted-foreground">{row.original.movementDirection === "ENTRY" ? "Entry" : "Exit"}</span>
        </div>
      ),
      meta: { headerTitle: "Operation" },
    },
    ...(showPaymentStatus ? [{
      accessorKey: "paymentStatus",
      header: "Payment",
      size: 150,
      minSize: 135,
      cell: ({ row }: { row: { original: OperatorOperationTableRow } }) => (
        <span className="whitespace-nowrap">{row.original.paymentStatus?.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) ?? "Not recorded"}</span>
      ),
      meta: { headerTitle: "Payment" },
    }] : []),
    {
      accessorKey: "status",
      header: "Operation status",
      size: 170,
      minSize: 150,
      cell: ({ row }) => {
        const isCompletedExit = row.original.movementDirection === "EXIT" && row.original.status !== "CANCELLED";
        const displayStatus = isCompletedExit ? "EXIT_RECORDED" : row.original.status;
        return <Badge className="max-w-full truncate" variant={statusVariant(displayStatus)}>{operationStatusLabel(displayStatus)}</Badge>;
      },
      meta: { headerTitle: "Operation status" },
    },
    {
      accessorKey: "createdAt",
      header: "Date",
      size: 190,
      minSize: 175,
      cell: ({ row }) => <time className="whitespace-nowrap text-muted-foreground" dateTime={row.original.createdAt}>{formatDate(row.original.createdAt)}</time>,
      meta: { headerTitle: "Date" },
    },
    {
      id: "action",
      header: "Action",
      size: 155,
      minSize: 140,
      cell: ({ row }) => {
        const operation = row.original;
        const crossingCanBeConfirmed = operation.isLatestVehicleMovement === true
          && !operation.crossingConfirmedAt
          && ((operation.movementDirection === "ENTRY" && operation.status === "READY_FOR_CLEARANCE")
            || (operation.movementDirection === "EXIT" && operation.status === "EXIT_RECORDED"));
        const canResume = operation.movementDirection !== "EXIT" && operation.status !== "CLEARED" && operation.status !== "RTC_RELEASED" && operation.status !== "EXIT_RECORDED" && operation.status !== "CANCELLED";
        if (crossingCanBeConfirmed) return <Button className="w-auto" nativeButton={false} render={<Link href={`/operator/operations/${operation.id}`} />} size="sm" variant="outline">Confirm crossing<ArrowRight /></Button>;
        return canResume ? <Button className="w-auto" nativeButton={false} render={<Link href={`/operator/operations/${operation.id}`} />} size="sm" variant="outline">{operation.status === "READY_FOR_CLEARANCE" ? "View receipt" : resumeLabel}<ArrowRight /></Button> : null;
      },
      meta: { headerTitle: "Action" },
    },
  ], [resumeLabel, showPaymentStatus]);

  const table = useTable({
    features: dataGridFeatures,
    data: rows,
    columns,
    getRowId: (operation) => operation.id,
    state: { pagination: paginationState },
    onPaginationChange: setPage,
  });

  const pageIndex = table.state.pagination.pageIndex;
  const pageSize = table.state.pagination.pageSize;
  const firstRow = rows.length ? pageIndex * pageSize + 1 : 0;
  const lastRow = Math.min((pageIndex + 1) * pageSize, rows.length);

  return (
    <DataGrid
      className="min-w-0"
      emptyMessage="No recent operations."
      recordCount={rows.length}
      table={table}
      tableLayout={{ dense: true, headerBackground: true, rowBorder: true }}
      tableClassNames={{
        base: showPaymentStatus ? "min-w-[1020px]" : "min-w-[920px]",
        bodyRow: "[&>td]:py-3",
      }}
    >
      <DataGridScrollArea orientation="horizontal">
        <DataGridTable />
      </DataGridScrollArea>
      {pagination && rows.length > pageSize ? (
        <Pagination>
          <PaginationContent className="w-full flex-wrap justify-between gap-x-3 gap-y-2 px-3">
            <PaginationItem className="text-sm text-muted-foreground">
              Page <span className="font-medium text-foreground">{pageIndex + 1}</span> of <span className="font-medium text-foreground">{pageCount}</span>
            </PaginationItem>
            <PaginationItem className="flex items-center gap-1">
              <PaginationPrevious
                aria-disabled={!table.getCanPreviousPage()}
                className={!table.getCanPreviousPage() ? "pointer-events-none opacity-50" : undefined}
                href="#previous-page"
                onClick={(event) => { event.preventDefault(); table.previousPage(); }}
                tabIndex={table.getCanPreviousPage() ? undefined : -1}
              />
              {getPageItems(pageIndex, pageCount).map((item) => item === "ellipsis-start" || item === "ellipsis-end" ? (
                <PaginationEllipsis key={item} />
              ) : (
                <PaginationLink
                  aria-label={`Go to page ${item + 1}`}
                  href={`#page-${item + 1}`}
                  isActive={pageIndex === item}
                  key={item}
                  onClick={(event) => { event.preventDefault(); table.setPageIndex(item); }}
                  size="icon"
                >
                  {item + 1}
                </PaginationLink>
              ))}
              <PaginationNext
                aria-disabled={!table.getCanNextPage()}
                className={!table.getCanNextPage() ? "pointer-events-none opacity-50" : undefined}
                href="#next-page"
                onClick={(event) => { event.preventDefault(); table.nextPage(); }}
                tabIndex={table.getCanNextPage() ? undefined : -1}
              />
            </PaginationItem>
            <PaginationItem>
              <NativeSelect
                aria-label="Rows per page"
                className="w-28"
                onChange={(event) => table.setPageSize(Number(event.target.value))}
                value={String(pageSize)}
              >
                <NativeSelectOption value="10">10 / page</NativeSelectOption>
                <NativeSelectOption value="20">20 / page</NativeSelectOption>
                <NativeSelectOption value="50">50 / page</NativeSelectOption>
              </NativeSelect>
            </PaginationItem>
          </PaginationContent>
          <p className="sr-only" role="status">Showing {firstRow} to {lastRow} of {rows.length} operations.</p>
        </Pagination>
      ) : null}
    </DataGrid>
  );
}
