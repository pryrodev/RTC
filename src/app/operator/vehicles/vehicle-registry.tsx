"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, CarFront, CheckCircle2, LoaderCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { useOperatorPageHeading } from "../operator-page-heading";
import { CountrySelect } from "@/components/operator/country-select";
import { notifySuccess } from "@/lib/notifications";
import { useOperatorVehicles } from "@/features/operator/vehicles/hooks/use-operator-vehicles";
import { useRegisterOperatorVehicle } from "@/features/operator/vehicles/hooks/use-register-operator-vehicle";
import type { OperatorVehicle, OperatorCategory } from "@/features/operator/vehicles/types";

type VehicleForm = { normalizedPlate: string; issuingCountry: string; categoryId: string; grossWeight: string; axleCount: string; seatingCapacity: string; vehicleUsage: string; trailerConfiguration: string };
const emptyForm: VehicleForm = { normalizedPlate: "", issuingCountry: "", categoryId: "", grossWeight: "", axleCount: "", seatingCapacity: "", vehicleUsage: "", trailerConfiguration: "" };

export default function OperatorVehicleRegistry({ initialSearch = "", scope }: { initialSearch?: string; scope: { userId: string; borderPostId: string } }) {
  const [search, setSearch] = useState(initialSearch); const [page, setPage] = useState(1);
  const [registerOpen, setRegisterOpen] = useState(false); const [form, setForm] = useState<VehicleForm>(emptyForm);
  const [error, setError] = useState("");
  const vehicleQuery = useOperatorVehicles(scope, { search, page });
  const registerMutation = useRegisterOperatorVehicle();
  const data = vehicleQuery.data;
  const loading = vehicleQuery.isPending || vehicleQuery.isFetching;
  const saving = registerMutation.isPending;
  useOperatorPageHeading({ title: "Vehicle registry", description: "Find or register a vehicle before an operation." });

  async function registerVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    try {
      const { vehicle } = await registerMutation.mutateAsync(form);
      const plate = vehicle.normalizedPlate;
      setForm(emptyForm); setRegisterOpen(false); setSearch(plate); setPage(1); notifySuccess("Vehicle added to the registry.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Vehicle could not be registered.");
    }
  }

  function updateForm<K extends keyof VehicleForm>(key: K, value: VehicleForm[K]) { setForm((current) => ({ ...current, [key]: value })); }
  const categories: OperatorCategory[] = data?.categories ?? []; const pageCount = data?.pageCount ?? 1;

  return <OperatorPageContent className="flex-1">
    {vehicleQuery.isError ? <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground" role="alert"><span className="flex items-center gap-2"><AlertCircle aria-hidden="true" className="size-4 text-destructive" />{vehicleQuery.error.message}</span><Button onClick={() => void vehicleQuery.refetch()} size="sm" variant="outline">Retry</Button></div> : null}
    {error ? <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground" role="alert">{error}</p> : null}

    <StatCardGroup>
      <StatCard icon={CarFront} label="Vehicles in registry" value={data ? data.total.toLocaleString() : vehicleQuery.isError ? "—" : <Skeleton aria-hidden="true" className="h-7 w-12" />} detail={vehicleQuery.isError ? "Registry could not be loaded" : search ? `Matching ${search}` : "Available in the vehicle registry"} />
      <StatCard icon={CheckCircle2} label="Active categories" value={data ? categories.length.toLocaleString() : vehicleQuery.isError ? "—" : <Skeleton aria-hidden="true" className="h-7 w-12" />} detail={vehicleQuery.isError ? "Category list could not be loaded" : "Available for registration"} />
    </StatCardGroup>

    <Frame spacing="sm" className="w-full">
      <FrameHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5"><FrameTitle>Registered vehicles</FrameTitle><p className="text-xs text-muted-foreground">Search the registry or add a vehicle.</p></div>
        <Button className="w-full sm:w-auto" onClick={() => { setRegisterOpen(true); setError(""); }} size="sm"><Plus />Register vehicle</Button>
      </FrameHeader>
      {loading && !data ? <FramePanel className="flex flex-col gap-3" aria-label="Loading vehicle records">{Array.from({ length: 5 }, (_, index) => <Skeleton className="h-12 w-full" key={index} />)}</FramePanel> : data?.items.length ? <FramePanel className="flex flex-col gap-0">
        <ul className="divide-y divide-border">{data.items.map((vehicle: OperatorVehicle) => <li className="flex min-w-0 flex-col justify-between gap-2 px-2 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4" key={vehicle.id}><div className="flex min-w-0 items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-primary"><CarFront aria-hidden="true" className="size-5" /></span><div className="min-w-0"><p className="font-mono text-sm font-semibold tracking-wide text-foreground">{vehicle.normalizedPlate}<span className="ml-2 font-sans text-xs font-medium text-muted-foreground">{vehicle.issuingCountry}</span></p><p className="mt-0.5 text-xs text-muted-foreground">{vehicle.category.group.name} · {vehicle.category.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{vehicle.grossWeight ? `${vehicle.grossWeight} tonnes` : null}{vehicle.axleCount ? `${vehicle.grossWeight ? " · " : ""}${vehicle.axleCount} axles` : null}{vehicle.seatingCapacity ? ` · ${vehicle.seatingCapacity} seats` : null}{vehicle.vehicleUsage ? ` · ${vehicle.vehicleUsage}` : null}{!vehicle.grossWeight && !vehicle.axleCount && !vehicle.seatingCapacity && !vehicle.vehicleUsage ? "No optional specifications" : null}</p></div></div><Button className="w-auto self-end sm:self-auto" nativeButton={false} render={<Link href={`/operator/operations/new?plate=${encodeURIComponent(vehicle.normalizedPlate)}&country=${encodeURIComponent(vehicle.issuingCountry)}`} />} size="sm" variant="outline">Start operation<ArrowRight /></Button></li>)}</ul>
        {pageCount > 1 ? <div className="flex items-center justify-between border-t border-border px-3 py-3 sm:px-4"><p className="text-xs text-muted-foreground">Page {page} of {pageCount}</p><div className="flex gap-2"><Button aria-label="Previous page" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} size="icon-sm" variant="outline"><ArrowLeft /></Button><Button aria-label="Next page" disabled={page >= pageCount || loading} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} size="icon-sm" variant="outline"><ArrowRight /></Button></div></div> : null}
      </FramePanel> : <FramePanel className="flex flex-col items-center gap-2 py-10 text-center"><CarFront aria-hidden="true" className="size-8 text-muted-foreground" /><h3 className="text-sm font-semibold text-foreground">{search ? "No matching vehicles" : "No vehicles registered"}</h3><p className="text-sm text-muted-foreground">{search ? "Check the plate or add this vehicle to the registry." : "Use Register vehicle above to add the first record."}</p></FramePanel>}
    </Frame>

    <Dialog onOpenChange={setRegisterOpen} open={registerOpen}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Register a vehicle</DialogTitle><DialogDescription>Enter its plate, issuing country and active category.</DialogDescription></DialogHeader>
        {categories.length === 0 ? <p className="rounded-lg border border-border bg-muted/50 p-3 text-sm text-foreground">There are no active vehicle categories. Ask an administrator to activate one before registration.</p> : <form className="flex flex-col gap-4" onSubmit={(event) => void registerVehicle(event)}>
          <div className="grid min-w-0 gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-1.5"><Label htmlFor="registry-plate">Plate number</Label><Input autoComplete="off" autoFocus className="uppercase" id="registry-plate" maxLength={40} onChange={(event) => updateForm("normalizedPlate", event.target.value.toUpperCase())} placeholder="Enter plate number" required value={form.normalizedPlate} /><p className="text-xs text-muted-foreground">Spaces and dashes are removed.</p></div>
            <CountrySelect id="registry-country" onValueChange={(value) => updateForm("issuingCountry", value)} value={form.issuingCountry} />
            <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2 xl:col-span-1"><Label htmlFor="registry-category">Vehicle category</Label><Select items={categories.map((item) => ({ value: item.id, label: `${item.group.name} · ${item.name}` }))} onValueChange={(value) => updateForm("categoryId", value ?? "")} value={form.categoryId}><SelectTrigger aria-label="Vehicle category" id="registry-category" className="w-full"><SelectValue placeholder="Choose a category" /></SelectTrigger><SelectContent>{categories.map((item) => <SelectItem key={item.id} value={item.id}>{item.group.name} · {item.name}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <details className="rounded-lg border border-border px-3 py-2"><summary className="cursor-pointer text-sm font-medium text-foreground">Optional specifications</summary><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1.5"><Label htmlFor="registry-weight">Gross weight (tonnes)</Label><Input id="registry-weight" inputMode="decimal" onChange={(event) => updateForm("grossWeight", event.target.value)} placeholder="12.5" value={form.grossWeight} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="registry-axles">Axle count</Label><Input id="registry-axles" inputMode="numeric" onChange={(event) => updateForm("axleCount", event.target.value)} placeholder="Number of axles" value={form.axleCount} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="registry-seats">Seating capacity</Label><Input id="registry-seats" inputMode="numeric" onChange={(event) => updateForm("seatingCapacity", event.target.value)} placeholder="Number of seats" value={form.seatingCapacity} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="registry-usage">Usage</Label><Input id="registry-usage" maxLength={80} onChange={(event) => updateForm("vehicleUsage", event.target.value)} placeholder="Vehicle use" value={form.vehicleUsage} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="registry-trailer">Trailer configuration</Label><Input id="registry-trailer" maxLength={80} onChange={(event) => updateForm("trailerConfiguration", event.target.value)} placeholder="Trailer details" value={form.trailerConfiguration} /></div>
          </div></details>
          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          <DialogFooter><Button disabled={saving} onClick={() => setRegisterOpen(false)} type="button" variant="outline">Cancel</Button><Button disabled={saving || !form.normalizedPlate.trim() || !/^[A-Z]{2}$/.test(form.issuingCountry) || !form.categoryId} type="submit">{saving ? <LoaderCircle className="animate-spin" /> : <CheckCircle2 />}Save vehicle</Button></DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>
  </OperatorPageContent>;
}
