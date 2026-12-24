"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import { useMemo, useState, type FormEvent } from "react";
import { CarFront, ChevronLeft, ChevronRight, Eye, Globe2, Layers3, Pencil, Search } from "lucide-react";
import { Frame, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { Badge } from "@/components/reui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Dialog as DialogRoot, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { updateVehicleClassificationSchema } from "@/modules/vehicles/schema";
import { notifySuccess } from "@/lib/notifications";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";

type VehicleRecord = {
  id: string; normalizedPlate: string; issuingCountry: string; categoryId: string;
  createdAt: string; updatedAt: string;
  presence: { status: "INSIDE" | "OUTSIDE" | "UNKNOWN" | "UNCONFIRMED"; direction: "ENTRY" | "EXIT" | null; crossingConfirmedAt: string | null; borderPost: string | null };
  category: { id: string; code: string; name: string; active: boolean; group: { id: string; code: string; name: string; active: boolean } };
};
type VehicleRegistryData = {
  items: VehicleRecord[];
  categories: Array<{ id: string; code: string; name: string; active: boolean; group: { name: string; active: boolean } }>;
  countries: string[];
  total: number;
  summary: { totalVehicles: number; categoriesInUse: number; countriesRepresented: number };
  page: number; pageSize: number; pageCount: number;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function presenceLabel(presence: VehicleRecord["presence"]) {
  if (presence.status === "INSIDE") return "Inside";
  if (presence.status === "OUTSIDE") return "Outside";
  if (presence.status === "UNCONFIRMED") return presence.direction === "ENTRY" ? "Entry unconfirmed" : "Exit unconfirmed";
  return "Unknown";
}

function presenceVariant(presence: VehicleRecord["presence"]) {
  if (presence.status === "INSIDE") return "success-light" as const;
  if (presence.status === "OUTSIDE") return "info-light" as const;
  if (presence.status === "UNCONFIRMED") return "warning-light" as const;
  return "outline" as const;
}


export default function VehicleRegistryManager({ initialData, initialSearch = "" }: { initialData: VehicleRegistryData; initialSearch?: string }) {
  const [search, setSearch] = useState(initialSearch);
  const [issuingCountry, setIssuingCountry] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<VehicleRecord | null>(null);
  const [classificationEditorOpen, setClassificationEditorOpen] = useState(false);
  const [classificationTargetId, setClassificationTargetId] = useState("");
  const [classificationReason, setClassificationReason] = useState("");
  const [classificationError, setClassificationError] = useState<string | null>(null);
  const params = useMemo(() => {
    const query = new URLSearchParams({ search, page: String(page) });
    if (issuingCountry) query.set("issuingCountry", issuingCountry);
    if (categoryId) query.set("categoryId", categoryId);
    return query;
  }, [categoryId, issuingCountry, page, search]);
  const vehicleQuery = useAdminResourceQuery<VehicleRegistryData>({
    resource: "vehicles",
    url: `/api/admin/vehicles?${params}`,
    filters: { search, issuingCountry, categoryId, page },
    initialData: search === initialSearch && !issuingCountry && !categoryId && page === 1 ? initialData : undefined,
  });
  const data = vehicleQuery.data ?? initialData;
  const loading = vehicleQuery.isFetching;
  const classificationMutation = useAdminResourceMutation(["vehicles", "vehicle-categories", "tax-rules", "operations"]);
  const classificationSaving = classificationMutation.isPending;
  const activeCategories = data.categories.filter((category) => category.active && category.group.active);

  function openClassificationEditor() {
    if (!selected) return;
    setClassificationTargetId(activeCategories.find((category) => category.id !== selected.categoryId)?.id ?? "");
    setClassificationReason("");
    setClassificationError(null);
    setClassificationEditorOpen(true);
  }

  async function changeClassification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const input = updateVehicleClassificationSchema.safeParse({ categoryId: classificationTargetId, reason: classificationReason });
    if (!input.success) {
      setClassificationError(input.error.issues[0]?.message ?? "Choose a category and enter a reason.");
      return;
    }
    setClassificationError(null);
    try {
      await classificationMutation.mutateAsync({
        url: `/api/admin/vehicles/${selected.id}/classification`,
        method: "PATCH",
        body: input.data,
      });
      setClassificationEditorOpen(false);
      setSelected(null);
      notifySuccess("Vehicle classification updated. Existing operations and assessments were retained.");
    } catch (cause) {
      setClassificationError(cause instanceof Error ? cause.message : "The classification could not be changed. Refresh and try again.");
    }
  }

  return <div className="min-w-0 space-y-4">
    <p className="text-sm text-muted-foreground">Search registered vehicles by plate, issuing country, and classification. Presence reflects the latest RTC-confirmed crossing, not live tracking.</p>

    <StatCardGroup>
      <StatCard icon={CarFront} label="Matching vehicle records" value={data.summary.totalVehicles.toLocaleString()} detail="Current filters" />
      <StatCard icon={Layers3} label="Categories represented" value={data.summary.categoriesInUse.toLocaleString()} detail="In registered vehicles" />
      <StatCard icon={Globe2} label="Registration countries" value={data.summary.countriesRepresented.toLocaleString()} detail="In registered vehicles" />
    </StatCardGroup>

    {vehicleQuery.isError ? <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm" role="alert"><span>{vehicleQuery.error?.message ?? "Vehicles could not be loaded."}</span><Button onClick={() => void vehicleQuery.refetch()} size="sm" variant="outline">Retry</Button></div> : null}

    <Frame aria-busy={loading} aria-label="Vehicle records" className="gap-0" spacing="sm">
      <FrameHeader className="gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle>Vehicle records</FrameTitle>
          <p className="text-sm text-muted-foreground">{data.total.toLocaleString()} {data.total === 1 ? "vehicle" : "vehicles"}</p>
        </div>
        <div className="grid w-full gap-2 sm:grid-cols-[minmax(16rem,1fr)_13rem_16rem]">
          <InputGroup className="h-11 sm:h-10">
            <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput aria-label="Search by registration plate" className="h-full text-base" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search registration plates" type="search" value={search} />
          </InputGroup>
          <label><span className="sr-only">Filter by registration country</span><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setIssuingCountry(event.target.value); setPage(1); }} value={issuingCountry}><NativeSelectOption value="">All countries</NativeSelectOption>{data.countries.map((country) => <NativeSelectOption key={country} value={country}>{country}</NativeSelectOption>)}</NativeSelect></label>
          <label><span className="sr-only">Filter by vehicle category</span><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setCategoryId(event.target.value); setPage(1); }} value={categoryId}><NativeSelectOption value="">All categories</NativeSelectOption>{data.categories.map((category) => <NativeSelectOption key={category.id} value={category.id}>{category.name}{category.active && category.group.active ? "" : " - inactive"}</NativeSelectOption>)}</NativeSelect></label>
        </div>
      </FrameHeader>
      <FramePanel className="min-w-0 p-0">
        {data.items.length ? (
          <Table className="min-w-[1100px]">
            <TableHeader className="bg-muted/60">
              <TableRow className="border-border/70 hover:bg-transparent">
                <TableHead className="h-11 px-4">Registration plate</TableHead><TableHead className="h-11 px-4">Issuing country</TableHead><TableHead className="h-11 px-4">Vehicle category</TableHead><TableHead className="h-11 px-4">Vehicle group</TableHead><TableHead className="h-11 px-4">Presence</TableHead><TableHead className="h-11 px-4">Record created</TableHead><TableHead className="h-11 px-4">Classification</TableHead>
                <TableHead className="sticky right-0 z-20 h-11 bg-muted/60 px-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody aria-busy={loading} className={loading ? "opacity-60 transition-opacity" : undefined}>
              {data.items.map((vehicle) => {
                const classificationActive = vehicle.category.active && vehicle.category.group.active;
                return <TableRow className="min-h-16" key={vehicle.id}>
                  <TableCell className="whitespace-nowrap px-4 py-3 font-mono text-sm font-semibold text-foreground">{vehicle.normalizedPlate}</TableCell>
                  <TableCell className="whitespace-nowrap px-4 py-3 font-mono text-sm text-muted-foreground">{vehicle.issuingCountry}</TableCell>
                  <TableCell className="px-4 py-3"><span className="block font-medium">{vehicle.category.name}</span><span className="mt-0.5 block text-sm text-muted-foreground">{vehicle.category.code}</span></TableCell>
                  <TableCell className="px-4 py-3"><span className="block">{vehicle.category.group.name}</span><span className="mt-0.5 block text-sm text-muted-foreground">{vehicle.category.group.code}</span></TableCell>
                  <TableCell className="px-4 py-3"><Badge variant={presenceVariant(vehicle.presence)}>{presenceLabel(vehicle.presence)}</Badge><span className="mt-1 block max-w-52 text-xs text-muted-foreground">{vehicle.presence.status === "UNKNOWN" ? "No movement has been confirmed" : vehicle.presence.status === "UNCONFIRMED" ? `${vehicle.presence.borderPost} · crossing not confirmed` : `${vehicle.presence.borderPost} · ${formatDate(vehicle.presence.crossingConfirmedAt!)}`}</span></TableCell>
                  <TableCell className="whitespace-nowrap px-4 py-3 text-sm text-muted-foreground">{formatDate(vehicle.createdAt)}</TableCell>
                  <TableCell className="px-4 py-3"><Badge variant={classificationActive ? "success-light" : "warning-light"}>{classificationActive ? "Active" : "Inactive"}</Badge></TableCell>
                  <TableCell className="sticky right-0 z-10 border-l border-border/70 bg-background px-4 py-3 text-right shadow-[-8px_0_8px_-8px_rgb(15_23_42_/_0.22)]"><Tooltip.Root>
                    <Tooltip.Trigger render={<Button aria-label={"View " + vehicle.normalizedPlate + " details"} className="bg-background" onClick={() => setSelected(vehicle)} size="icon-sm" type="button" variant="outline" />}><Eye aria-hidden="true" /></Tooltip.Trigger>
                    <Tooltip.Portal><Tooltip.Positioner className="z-[100]" side="top" sideOffset={8}><Tooltip.Popup className="z-[101] whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md">View vehicle details</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
                  </Tooltip.Root></TableCell>
                </TableRow>;
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-4 text-center"><CarFront aria-hidden="true" className="size-5 text-muted-foreground" /><p className="text-sm font-medium">{loading ? "Loading vehicles" : "No vehicle records found"}</p><p className="text-sm text-muted-foreground">{loading ? "Vehicle records are being refreshed." : "Adjust the filters or records will appear when an operator registers a vehicle."}</p></div>
        )}
      </FramePanel>
      {data.items.length ? <FrameFooter className="flex-row items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-muted-foreground">Showing {(data.page - 1) * data.pageSize + 1} - {Math.min(data.page * data.pageSize, data.total)} of {data.total}</p>
        <nav aria-label="Vehicle pages" className="flex items-center gap-1"><Button aria-label="Previous page" disabled={data.page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} size="icon-sm" type="button" variant="outline"><ChevronLeft aria-hidden="true" /></Button><span className="min-w-20 px-2 text-center text-sm text-muted-foreground">{data.page} / {data.pageCount}</span><Button aria-label="Next page" disabled={data.page >= data.pageCount || loading} onClick={() => setPage((value) => Math.min(data.pageCount, value + 1))} size="icon-sm" type="button" variant="outline"><ChevronRight aria-hidden="true" /></Button></nav>
      </FrameFooter> : null}
    </Frame>
    <Sheet onOpenChange={(open) => { if (!open && !classificationEditorOpen) setSelected(null); }} open={selected !== null}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-lg" showCloseButton>
        <SheetHeader className="border-b border-border px-5 py-4 pr-12">
          <SheetTitle>{selected?.normalizedPlate ?? "Vehicle details"}</SheetTitle>
          <SheetDescription>Vehicle record - {selected?.category.name ?? ""}</SheetDescription>
        </SheetHeader>
        {selected ? <>
          <dl className="divide-y divide-border px-5">
            {[
              ["Issuing country", selected.issuingCountry],
              ["Vehicle category", selected.category.name + " (" + selected.category.code + ")"],
              ["Vehicle group", selected.category.group.name + " (" + selected.category.group.code + ")"],
              ["Classification", selected.category.active && selected.category.group.active ? "Active" : "Inactive - retained for history"],
              ["Recorded presence", presenceLabel(selected.presence)],
              ["Latest crossing", selected.presence.crossingConfirmedAt ? `${selected.presence.borderPost} · ${formatDate(selected.presence.crossingConfirmedAt)}` : selected.presence.status === "UNCONFIRMED" ? `${selected.presence.borderPost} · waiting for operator confirmation` : "No confirmed crossing recorded"],
              ["Record created", formatDate(selected.createdAt)],
              ["Last updated", formatDate(selected.updatedAt)],
            ].map(([label, value]) => <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-3 text-sm" key={label}><dt className="text-muted-foreground">{label}</dt><dd className="break-words font-medium text-foreground">{value}</dd></div>)}
          </dl>
          <SheetFooter className="border-t border-border px-5 py-4">
            <p className="text-xs leading-relaxed text-muted-foreground">Classification changes apply to future operations. Existing operation and assessment records remain unchanged.</p>
            <Button className="w-full" disabled={classificationSaving || activeCategories.every((category) => category.id === selected.categoryId)} onClick={openClassificationEditor} type="button" variant="outline"><Pencil aria-hidden="true" />Change classification</Button>
          </SheetFooter>
        </> : null}
      </SheetContent>
    </Sheet>

    <DialogRoot onOpenChange={(open) => { if (!open && !classificationSaving) setClassificationEditorOpen(false); }} open={classificationEditorOpen}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-b border-border px-5 py-4 pr-12">
          <DialogTitle>Reclassify vehicle</DialogTitle>
          <DialogDescription>Choose the verified vehicle class and record its source.</DialogDescription>
        </DialogHeader>
        {selected ? <form className="space-y-4 p-5" onSubmit={(event) => void changeClassification(event)}>
          <div className="rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-sm"><span className="font-medium">{selected.normalizedPlate}</span><span className="ml-2 text-muted-foreground">Current: {selected.category.group.name} - {selected.category.name}</span></div>
          <label className="block space-y-1.5 text-sm font-medium" htmlFor="vehicle-classification">Verified vehicle classification
            <NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" id="vehicle-classification" onChange={(event) => setClassificationTargetId(event.target.value)} required value={classificationTargetId}>
              <NativeSelectOption disabled value="">Choose a classification</NativeSelectOption>
              {activeCategories.filter((category) => category.id !== selected.categoryId).map((category) => <NativeSelectOption key={category.id} value={category.id}>{category.group.name} - {category.name}</NativeSelectOption>)}
            </NativeSelect>
            <span className="block text-xs font-normal text-muted-foreground">Select the category supported by the vehicle documents or inspection.</span>
          </label>
          <label className="block space-y-1.5 text-sm font-medium" htmlFor="classification-reason">Reason and verification source
            <Textarea className="min-h-24 resize-y px-3 py-2 text-base" id="classification-reason" maxLength={1000} onChange={(event) => setClassificationReason(event.target.value)} placeholder="For example: matched to registration document or inspection record" required value={classificationReason} />
            <span className="block text-xs font-normal text-muted-foreground">Do not include personal or payment details.</span>
          </label>
          {classificationError ? <p className="text-sm text-destructive" role="alert">{classificationError}</p> : null}
          <DialogFooter className="-mx-5 -mb-5 mt-5 border-t border-border bg-muted/50 px-5 py-4">
            <div className="ml-auto flex w-fit gap-2">
              <Button disabled={classificationSaving} onClick={() => setClassificationEditorOpen(false)} size="sm" type="button" variant="outline">Cancel</Button>
              <Button disabled={classificationSaving} size="sm" type="submit">{classificationSaving ? "Saving..." : "Save classification"}</Button>
            </div>
          </DialogFooter>
        </form> : null}
      </DialogContent>
    </DialogRoot>
  </div>;
}
