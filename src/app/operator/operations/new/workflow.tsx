"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Calculator, CarFront, CheckCircle2, CircleAlert, LoaderCircle, Plus, Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Badge } from "@/components/reui/badge";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { useOperatorPageHeading } from "@/app/operator/operator-page-heading";
import { CountrySelect } from "@/components/operator/country-select";
import { countryOptions } from "@/lib/countries";
import { notifyError, notifyInfo, notifySuccess, notifyWarning } from "@/lib/notifications";
import { useAssessOperatorOperation, useConfirmOperatorCrossing, useCreateOperatorOperation, useUpdateOperatorOperationCategory, useUpdateOperatorOperationMovement } from "@/features/operator/operations/hooks/use-operator-operation-mutations";
import { operatorOperationKeys } from "@/features/operator/operations/query-keys";
import type { OperatorOperation, CreateOperatorOperationInput } from "@/features/operator/operations/types";
import type { OperatorVehicle, OperatorCategory } from "@/features/operator/vehicles/types";
import { useOperatorVehicles } from "@/features/operator/vehicles/hooks/use-operator-vehicles";
import { useRegisterOperatorVehicle } from "@/features/operator/vehicles/hooks/use-register-operator-vehicle";
import PaymentCheckout from "./payment-checkout";
import { DriverMovementDialog, type DriverMovementRecord } from "@/components/operator/driver-movement-dialog";

type VehicleForm = { normalizedPlate: string; issuingCountry: string; categoryId: string; grossWeight: string; axleCount: string; seatingCapacity: string; vehicleUsage: string; trailerConfiguration: string };
const emptyVehicleForm: VehicleForm = { normalizedPlate: "", issuingCountry: "", categoryId: "", grossWeight: "", axleCount: "", seatingCapacity: "", vehicleUsage: "", trailerConfiguration: "" };

function normalizePlate(value: string) {
  return value.toUpperCase().replace(/[\s-]+/g, "");
}

function countryLabel(code: string) {
  return countryOptions.find((country) => country.code === code)?.label ?? code;
}

function operationStatusLabel(status: string) {
  const labels: Record<string, string> = {
    INITIATED: "Awaiting vehicle check",
    VEHICLE_VERIFIED: "Vehicle matched",
    EXIT_RECORDED: "Exit recorded",
    AWAITING_PAYMENT: "Awaiting payment",
    READY_FOR_CLEARANCE: "Payment complete",
    UNDER_REVIEW: "Fee needs review",
    CANCELLED: "Cancelled",
    CLEARED: "Cleared",
  };
  return labels[status] ?? status.replaceAll("_", " ");
}

function operationStageTitle(status: string) {
  if (status === "INITIATED") return "Confirm vehicle";
  if (status === "VEHICLE_VERIFIED") return "Calculate border fee";
  if (status === "EXIT_RECORDED") return "Exit recorded";
  if (status === "AWAITING_PAYMENT") return "Payment";
  if (status === "READY_FOR_CLEARANCE") return "Payment complete";
  if (status === "RTC_RELEASED") return "Legacy release record";
  if (status === "CLEARED") return "Operation cleared";
  if (status === "UNDER_REVIEW") return "Fee needs review";
  return "Vehicle operation";
}

function reviewMessage(decision?: string | null) {
  if (decision === "NO_MATCH") return "No fee rule was found for this vehicle. Check its category or ask an administrator to review the fee rules.";
  if (decision === "MISSING_INFORMATION") return "More vehicle details are needed before a fee can be calculated.";
  if (decision === "CONFLICT") return "The fee rules conflict. Ask an administrator to review them.";
  if (decision === "EXEMPT") return "This vehicle may qualify for an exemption. Ask an administrator to review it.";
  return "The border fee could not be calculated. Ask an administrator to review this operation.";
}

function assessmentOutcomeLabel(decision: string, operationStatus?: string) {
  if (decision === "APPLICABLE" && operationStatus === "READY_FOR_CLEARANCE") return "Payment complete";
  const labels: Record<string, string> = {
    APPLICABLE: "Payment required",
    EXEMPT: "Possible fee exemption",
    NO_MATCH: "No fee rule found",
    MISSING_INFORMATION: "More vehicle details needed",
    CONFLICT: "Conflicting fee rules",
  };
  return labels[decision] ?? decision.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function NewOperationWorkflow({ scope, initialPlate = "", initialCountry = "", initialVehicle, initialOperation, initialIdentification = "MANUAL", initialOcrReceipt = "", embedded = false, onOperationStarted, onOperationUpdated, onOperationCompleted, onProgressChange, onBackToIdentify }: { scope: { userId: string; borderPostId: string }; initialPlate?: string; initialCountry?: string; initialVehicle?: OperatorVehicle; initialOperation?: OperatorOperation; initialIdentification?: "OCR" | "MANUAL"; initialOcrReceipt?: string; embedded?: boolean; onOperationStarted?: () => void; onOperationUpdated?: () => void; onOperationCompleted?: () => void; onProgressChange?: (step: number, direction?: "ENTRY" | "EXIT") => void; onBackToIdentify?: () => void }) {
  const prefilledPlate = initialPlate.trim().toUpperCase(); const prefilledCountry = initialCountry.trim().toUpperCase();
  const [search, setSearch] = useState(prefilledPlate); const [debouncedSearch, setDebouncedSearch] = useState(prefilledPlate); const [vehicleId, setVehicleId] = useState(initialVehicle?.id ?? ""); const [movementDirection, setMovementDirection] = useState<"ENTRY" | "EXIT">(initialOperation?.movementDirection ?? "ENTRY");
  const [operation, setOperation] = useState<OperatorOperation | null>(initialOperation ?? null);
  const [newVehicle, setNewVehicle] = useState<VehicleForm>({ ...emptyVehicleForm, normalizedPlate: prefilledPlate, issuingCountry: prefilledCountry });
  const [pickerOpen, setPickerOpen] = useState(false); const [registerOpen, setRegisterOpen] = useState(false); const [categoryDialogOpen, setCategoryDialogOpen] = useState(false); const [categoryId, setCategoryId] = useState(""); const [startOpen, setStartOpen] = useState(false); const [editingMovement, setEditingMovement] = useState(false); const [movementReadOnly, setMovementReadOnly] = useState(false); const [viewingMovement, setViewingMovement] = useState(false); const [viewingAssessment, setViewingAssessment] = useState(false);
  const [error, setError] = useState("");
  const exactPlateLookup = Boolean(prefilledPlate) && search === prefilledPlate && debouncedSearch === prefilledPlate;
  const vehicleQuery = useOperatorVehicles(scope, { search: debouncedSearch, ...(prefilledCountry ? { issuingCountry: prefilledCountry } : {}), ...(exactPlateLookup ? { exact: true } : {}) }, { enabled: !initialVehicle || pickerOpen || registerOpen || categoryDialogOpen });
  const vehicles: OperatorVehicle[] = vehicleQuery.data?.items ?? [];
  const categories: OperatorCategory[] = vehicleQuery.data?.categories ?? [];
  const loadingVehicles = vehicleQuery.isPending || vehicleQuery.isFetching;
  const registerMutation = useRegisterOperatorVehicle();
  const queryClient = useQueryClient();
  const createOperationMutation = useCreateOperatorOperation();
  const createOperationInFlight = useRef(false);
  const createOperationAttempt = useRef<{ vehicleId: string; movementDirection: "ENTRY" | "EXIT"; idempotencyKey: string } | null>(null);
  const updateMovementMutation = useUpdateOperatorOperationMovement();
  const updateCategoryMutation = useUpdateOperatorOperationCategory();
  const assessOperationMutation = useAssessOperatorOperation();
  const confirmCrossingMutation = useConfirmOperatorCrossing();
  const busy = createOperationMutation.isPending || updateMovementMutation.isPending || updateCategoryMutation.isPending || assessOperationMutation.isPending || confirmCrossingMutation.isPending;
  useOperatorPageHeading(!embedded ? operation?.crossingConfirmedAt
    ? { title: "Crossing recorded", description: operation.movementDirection === "ENTRY" ? "The vehicle's entry crossing was confirmed at this border." : "The vehicle's exit crossing was confirmed at this border." }
    : operation?.movementDirection === "EXIT"
    ? { title: "Exit movement recorded", description: "Confirm the crossing after the vehicle physically passes this border." }
    : operation?.status === "READY_FOR_CLEARANCE"
    ? { title: "Payment complete", description: "Payment was verified and the receipt issued. RTC fee collection is complete." }
    : operation?.status === "RTC_RELEASED"
      ? { title: "Legacy release record", description: "This operation has a prior RTC release record." }
      : operation
        ? { title: "Resume operation", description: "Continue this saved operation from its current stage." }
        : { title: "Start a border operation", description: "Identify the vehicle, match its registry record, then record entry or exit." }
    : null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 150);
    return () => clearTimeout(timer);
  }, [search]);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    try {
      const { vehicle } = await registerMutation.mutateAsync(newVehicle);
      setSearch(vehicle.normalizedPlate); setVehicleId(vehicle.id); notifySuccess("Vehicle added to the registry."); setRegisterOpen(false); setPickerOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Vehicle could not be registered."); }
  }
  async function start(driverRecord?: DriverMovementRecord) {
    setError("");
    if (createOperationInFlight.current) return;
    if (editingMovement && operation) {
      if (!driverRecord) return;
      createOperationInFlight.current = true;
      try {
        const payload = await updateMovementMutation.mutateAsync({ operationId: operation.id, movementDirection, driverRecord });
        setOperation(payload.operation); setEditingMovement(false); setMovementReadOnly(false); setViewingAssessment(false); setStartOpen(false); onProgressChange?.(3); notifySuccess("Movement updated."); onOperationUpdated?.();
      } catch (cause) { notifyError(cause instanceof Error ? cause.message : "Movement could not be updated."); }
      finally { createOperationInFlight.current = false; }
      return;
    }
    if (!selectedVehicle) return;
    if (!driverRecord) return;
    createOperationInFlight.current = true;
    try {
      const ocrMatchesVehicle = initialIdentification === "OCR" && normalizePlate(selectedVehicle.normalizedPlate) === normalizePlate(prefilledPlate);
      const useOcrReceipt = ocrMatchesVehicle;
      const previousAttempt = createOperationAttempt.current;
      const idempotencyKey = previousAttempt?.vehicleId === selectedVehicle.id && previousAttempt.movementDirection === movementDirection
        ? previousAttempt.idempotencyKey
        : crypto.randomUUID();
      createOperationAttempt.current = { vehicleId: selectedVehicle.id, movementDirection, idempotencyKey };
      const input: CreateOperatorOperationInput = { vehicleId: selectedVehicle.id, movementDirection, idempotencyKey, driverRecord, identification: { method: useOcrReceipt ? "OCR" : "MANUAL", ...(useOcrReceipt ? { ocrReceipt: initialOcrReceipt, confirmedPlate: prefilledPlate } : {}) } };
      const { operation: createdOperation } = await createOperationMutation.mutateAsync(input);
      createOperationAttempt.current = null;
      if (!onOperationStarted) void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
      const payload = { operation: createdOperation };
      setOperation(payload.operation); setPickerOpen(false); setStartOpen(false); setViewingMovement(false); setViewingAssessment(false);
      if (payload.operation.movementDirection === "EXIT") {
        notifySuccess("Exit movement recorded. Confirm after the vehicle crosses the border.");
        onProgressChange?.(3, "EXIT");
      } else {
        notifyInfo("Movement recorded. Next, calculate the border fee.");
        onProgressChange?.(3, "ENTRY");
      }
      onOperationStarted?.();
    } catch (cause) {
      notifyError(cause instanceof Error ? cause.message : "Could not record the movement.");
    } finally {
      createOperationInFlight.current = false;
    }
  }
  async function assess() {
    if (!operation) return; setError("");
    try {
      const payload = await assessOperationMutation.mutateAsync({ operationId: operation.id, idempotencyKey: crypto.randomUUID() });
      setOperation(payload.operation);
      if (payload.operation.status === "AWAITING_PAYMENT") onProgressChange?.(4);
      if (payload.operation.status === "READY_FOR_CLEARANCE") onProgressChange?.(4);
      if (payload.operation.status === "UNDER_REVIEW") notifyWarning("The border fee needs review.");
      else notifySuccess("Border fee calculated.");
      onOperationUpdated?.();
    }
    catch (cause) { notifyError(cause instanceof Error ? cause.message : "Assessment failed."); }
  }
  async function saveCategory() {
    if (!operation || !categoryId) return;
    try {
      const result = await updateCategoryMutation.mutateAsync({ operationId: operation.id, categoryId });
      setOperation(result.operation);
      setCategoryDialogOpen(false);
      notifySuccess("Vehicle category updated. Try calculating the border fee again.");
      onOperationUpdated?.();
    } catch (cause) {
      notifyError(cause instanceof Error ? cause.message : "Vehicle category could not be updated.");
    }
  }
  function updateVehicle<K extends keyof VehicleForm>(key: K, value: VehicleForm[K]) { setNewVehicle((current) => ({ ...current, [key]: value })); }
  function openMovementEditor(readOnly: boolean) {
    if (!operation) return;
    setMovementDirection(operation.movementDirection);
    setEditingMovement(true);
    setMovementReadOnly(readOnly);
    setStartOpen(true);
    onProgressChange?.(2);
  }
  function returnToMovement() {
    setViewingAssessment(false);
    setViewingMovement(true);
    onProgressChange?.(2);
  }
  function continueFromMovement() {
    setViewingMovement(false);
    setViewingAssessment(Boolean(operation?.assessment));
    onProgressChange?.(3);
  }
  function returnToCurrentStage() {
    setViewingMovement(false);
    setViewingAssessment(false);
    onProgressChange?.(operation?.status === "EXIT_RECORDED" ? 3 : operation?.status === "READY_FOR_CLEARANCE" || operation?.status === "AWAITING_PAYMENT" ? 4 : 3, operation?.movementDirection);
  }
  function paymentVerified(status: string) {
    setOperation((current) => current ? { ...current, status } : current);
    onProgressChange?.(4);
    onOperationUpdated?.();
    notifySuccess("Payment verified. RTC fee collection is complete.");
  }
  async function confirmCrossing() {
    if (!operation || operation.crossingConfirmedAt) return;
    setError("");
    try {
      const result = await confirmCrossingMutation.mutateAsync(operation.id);
      setOperation(result.operation);
      onOperationUpdated?.();
      notifySuccess(operation.movementDirection === "ENTRY" ? "Entry crossing recorded." : "Exit crossing recorded.");
      onOperationCompleted?.();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Crossing confirmation could not be saved.";
      setError(message);
      notifyError(message);
    }
  }
  const exactMatches = exactPlateLookup
    ? vehicles.filter((vehicle) => normalizePlate(vehicle.normalizedPlate) === normalizePlate(prefilledPlate) && (!prefilledCountry || vehicle.issuingCountry === prefilledCountry))
    : [];
  const selectedVehicle = operation?.vehicle ?? vehicles.find((item) => item.id === vehicleId) ?? (initialVehicle?.id === vehicleId ? initialVehicle : undefined) ?? (exactMatches.length === 1 ? exactMatches[0] : undefined);
  const ambiguousExactMatches = exactMatches.length > 1 && !selectedVehicle;
  const exactLookupComplete = exactPlateLookup && !loadingVehicles && !vehicleQuery.isError;
  const canRegisterVehicle = !prefilledPlate || (exactLookupComplete && exactMatches.length === 0);
  const activeVehicle = Boolean(selectedVehicle?.category.active && selectedVehicle.category.group.active);
  const canCorrectCategory = Boolean(operation && operation.movementDirection === "ENTRY" && ((operation.status === "VEHICLE_VERIFIED" && !operation.assessment) || (operation.status === "UNDER_REVIEW" && operation.assessment?.decision === "NO_MATCH")));
  const isExitMovement = operation?.movementDirection === "EXIT";

  return <OperatorPageContent className={`${embedded ? "gap-4" : "flex-1"} [&_.text-2xl]:text-xl [&_svg]:size-4`}>
    {error || vehicleQuery.isError ? <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm leading-5 text-foreground" role="alert"><CircleAlert aria-hidden="true" className="size-[1lh] shrink-0 text-destructive" /><span>{error || vehicleQuery.error?.message}</span>{vehicleQuery.isError ? <Button onClick={() => void vehicleQuery.refetch()} size="sm" type="button" variant="outline">Retry search</Button> : null}</div> : null}

    <Frame spacing="sm"><FrameHeader className="flex-row items-center justify-between gap-3"><FrameTitle>{operation ? operation.crossingConfirmedAt ? "Crossing recorded" : isExitMovement ? "Exit movement recorded" : viewingMovement ? "Movement recorded" : viewingAssessment ? "Border fee" : operation.status === "UNDER_REVIEW" ? "Fee needs review" : operation.status === "READY_FOR_CLEARANCE" ? "Collection summary" : operationStageTitle(operation.status) : selectedVehicle ? "Vehicle matched" : "Find vehicle"}</FrameTitle>{operation ? <div className="flex flex-wrap items-center justify-end gap-2"><Badge variant="primary-light">{operation.movementDirection === "ENTRY" ? "Entry" : "Exit"}</Badge><Badge variant={isExitMovement || operation.status === "CLEARED" || operation.status === "RTC_RELEASED" || operation.status === "EXIT_RECORDED" || operation.status === "VEHICLE_VERIFIED" || operation.status === "READY_FOR_CLEARANCE" ? "success-light" : operation.status === "UNDER_REVIEW" ? "warning-light" : operation.status === "CANCELLED" ? "destructive-light" : "info-light"}>{operation.crossingConfirmedAt ? "Crossing confirmed" : isExitMovement ? "Exit movement recorded" : operationStatusLabel(operation.status)}</Badge></div> : null}</FrameHeader><FramePanel aria-live="polite" className="flex flex-col gap-3">
      {selectedVehicle ? <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="flex size-9 items-center justify-center rounded-md bg-muted text-primary"><CarFront aria-hidden="true" className="size-5" /></span><div className="flex flex-col gap-1"><p className="font-mono text-sm font-semibold text-foreground">{selectedVehicle.normalizedPlate} <span className="font-sans text-xs text-muted-foreground">{countryLabel(selectedVehicle.issuingCountry)} ({selectedVehicle.issuingCountry})</span></p><p className="text-xs text-muted-foreground">{selectedVehicle.category.group.name} · {selectedVehicle.category.name}</p><div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">{selectedVehicle.grossWeight ? <span>Gross weight: {selectedVehicle.grossWeight} t</span> : null}{selectedVehicle.axleCount ? <span>Axles: {selectedVehicle.axleCount}</span> : null}{selectedVehicle.seatingCapacity ? <span>Seats: {selectedVehicle.seatingCapacity}</span> : null}{selectedVehicle.vehicleUsage ? <span>Usage: {selectedVehicle.vehicleUsage}</span> : null}{selectedVehicle.trailerConfiguration ? <span>Trailer: {selectedVehicle.trailerConfiguration}</span> : null}</div></div></div><p className="text-xs text-muted-foreground">{activeVehicle ? "Active classification" : "Inactive classification"}</p></div> : loadingVehicles && prefilledPlate ? <p className="text-sm text-muted-foreground" role="status">Looking up {prefilledPlate} in the vehicle registry…</p> : ambiguousExactMatches ? <div className="flex flex-col gap-2" role="group" aria-label="Registered vehicles matching this plate"><p className="text-sm text-muted-foreground">Several registered vehicles use this plate. Choose the country record.</p><div className="flex flex-wrap gap-2">{exactMatches.map((vehicle) => <Button aria-pressed={vehicleId === vehicle.id} key={vehicle.id} onClick={() => setVehicleId(vehicle.id)} size="sm" type="button" variant={vehicleId === vehicle.id ? "secondary" : "outline"}>{countryLabel(vehicle.issuingCountry)} ({vehicle.issuingCountry})</Button>)}</div></div> : exactLookupComplete && exactMatches.length === 0 ? <p className="text-sm text-muted-foreground">No registry record matches {prefilledPlate}. Add its country to register it.</p> : prefilledPlate && vehicleQuery.isError ? <p className="text-sm text-muted-foreground" role="status">Registry lookup is unavailable. Retry before continuing.</p> : <p className="text-sm text-muted-foreground">No vehicle selected.</p>}
      {!operation && selectedVehicle?.operations.length ? <p className="text-xs text-muted-foreground">Recent border operation: {selectedVehicle.operations[0]?.reference} · {selectedVehicle.operations[0]?.status.replaceAll("_", " ").toLowerCase()}</p> : null}
      {selectedVehicle && !activeVehicle ? <p className="text-sm text-muted-foreground">This vehicle’s category is inactive. Choose an active vehicle to continue.</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!operation && onBackToIdentify ? <Button onClick={onBackToIdentify} size="sm" type="button" variant="outline"><ArrowLeft />Back</Button> : null}
        {!operation && !selectedVehicle && !prefilledPlate ? <Button onClick={() => { setPickerOpen(true); setError(""); }} size="sm" type="button" variant="outline"><CarFront />Choose vehicle</Button> : null}
        {!operation && !selectedVehicle && !ambiguousExactMatches && canRegisterVehicle ? <Button onClick={() => { setRegisterOpen(true); setError(""); }} size="sm" type="button"><Plus />{prefilledPlate ? "Register this vehicle" : "Register vehicle"}</Button> : null}
        {selectedVehicle && !operation ? <Button disabled={!activeVehicle || busy} onClick={() => { onProgressChange?.(2); setStartOpen(true); }} size="sm">Continue<ArrowRight /></Button> : null}
      </div>
      {operation && viewingMovement ? <div className="flex flex-col gap-3 border-t border-border pt-3">
        <p className="text-xs text-muted-foreground">Operation {operation.reference}</p>
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-3"><p className="text-sm font-medium text-foreground">{operation.movementDirection === "ENTRY" ? "Entering Rwanda" : "Leaving Rwanda"}</p><p className="mt-1 text-xs text-muted-foreground">This movement has been recorded for this vehicle.</p></div>
        {operation.assessment ? <p className="text-xs text-muted-foreground">The border fee has already been calculated, so Entry or Exit can’t be changed.</p> : null}
        <div className="flex flex-wrap gap-2"><Button onClick={continueFromMovement} size="sm" type="button">Continue to border fee<ArrowRight /></Button>{!operation.assessment && operation.status === "VEHICLE_VERIFIED" ? <Button onClick={() => openMovementEditor(false)} size="sm" type="button" variant="outline">Change movement</Button> : null}</div>
      </div> : null}
        {operation && !viewingMovement ? <div className="flex flex-col gap-3 border-t border-border pt-3">
        <p className="text-xs text-muted-foreground">Operation {operation.reference}</p>
        {isExitMovement ? <div className="flex flex-col gap-2"><p className="text-sm text-muted-foreground">No RTC fee is due for this exit movement.</p>{operation.crossingConfirmedAt ? <p className="text-sm font-medium text-foreground">Exit crossing recorded.</p> : <><p className="text-sm text-muted-foreground">Confirm after the vehicle physically passes this border.</p><Button className="w-full sm:w-auto" disabled={busy} onClick={() => void confirmCrossing()} size="sm" type="button">{confirmCrossingMutation.isPending ? <LoaderCircle className="animate-spin" /> : <CheckCircle2 aria-hidden="true" />}Confirm exit crossing</Button></>}<Button className="w-full sm:w-auto" nativeButton={false} render={<Link href="/operator" />} size="sm" variant="outline"><ArrowLeft />Back to overview</Button></div> : null}
        {!isExitMovement && operation.status === "VEHICLE_VERIFIED" ? <div className="flex flex-col gap-2"><p className="text-sm text-muted-foreground">{operation.assessment ? "The border fee was already calculated. Continue to view the result." : "Vehicle details match. Calculate the border fee."}</p><div className="flex flex-wrap items-center justify-between gap-2"><Button onClick={returnToMovement} size="sm" type="button" variant="outline"><ArrowLeft />Back</Button><div className="ml-auto flex flex-wrap items-center justify-end gap-2">{canCorrectCategory ? <Button disabled={busy} onClick={() => { setCategoryId(operation.vehicle.category.id); setCategoryDialogOpen(true); }} size="sm" type="button" variant="outline"><Tags aria-hidden="true" />Change category</Button> : null}<Button className="border-sky-500 bg-sky-500 text-white hover:bg-sky-600" disabled={busy} onClick={() => void assess()} size="sm">{busy ? <LoaderCircle className="animate-spin" /> : operation.assessment ? <ArrowRight aria-hidden="true" /> : <Calculator aria-hidden="true" />}{operation.assessment ? "Continue" : "Calculate border fee"}</Button></div></div></div> : null}
        {!isExitMovement && operation.assessment ? <section aria-label="Border fee" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
             <p className="text-sm font-semibold text-foreground">{assessmentOutcomeLabel(operation.assessment.decision, operation.status)}</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(operation.assessment.currencyTotals).map(([currency, amount]) => <span className="text-sm font-semibold tabular-nums text-foreground" key={currency}>{currency} {String(amount)}</span>)}
            </div>
          </div>
        </section> : null}
        {operation.status === "AWAITING_PAYMENT" && operation.assessment?.decision === "APPLICABLE" ? viewingAssessment ? <div className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between"><Button className="w-full sm:w-auto" onClick={returnToMovement} size="sm" type="button" variant="outline"><ArrowLeft />Back to movement</Button><Button className="w-full sm:w-auto" onClick={returnToCurrentStage} size="sm" type="button">Continue to payment<ArrowRight /></Button></div> : <PaymentCheckout assessmentId={operation.assessment.id} onBack={returnToMovement} onPaymentVerified={paymentVerified} /> : null}
        {operation.status === "READY_FOR_CLEARANCE" ? <div className="flex flex-col gap-3 pt-1"><p className="text-sm leading-5 text-muted-foreground">Payment verified and receipt issued. RTC fee collection is complete.</p>{operation.crossingConfirmedAt ? <p className="text-sm font-medium text-foreground">Entry crossing recorded.</p> : <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3"><p className="text-sm text-muted-foreground">Confirm after the vehicle physically passes this border. Payment verification alone does not confirm a crossing.</p><Button className="w-full sm:w-auto" disabled={busy} onClick={() => void confirmCrossing()} size="sm" type="button">{confirmCrossingMutation.isPending ? <LoaderCircle className="animate-spin" /> : <CheckCircle2 aria-hidden="true" />}Confirm entry crossing</Button></div>}<div className="flex flex-col gap-2 sm:flex-row sm:items-center">{operation.assessment?.receipt ? <Button className="w-full sm:w-auto" nativeButton={false} render={<a href={`/api/operator/receipts/${operation.assessment.receipt.id}`} target="_blank" rel="noopener noreferrer" />} size="sm">Print receipt</Button> : null}<Button className="w-full sm:w-auto" nativeButton={false} render={<Link href="/operator" />} size="sm" variant="outline"><ArrowLeft />Back to overview</Button></div></div> : null}
        {!isExitMovement && operation.status === "UNDER_REVIEW" ? <div className="flex flex-col items-start gap-2"><p className="text-sm text-foreground">{reviewMessage(operation.assessment?.decision)}</p><div className="flex flex-wrap gap-2">{operation.assessment?.decision === "NO_MATCH" ? <><Button disabled={busy} onClick={() => void assess()} size="sm" type="button">{busy ? <LoaderCircle className="animate-spin" /> : null}Try fee calculation again</Button><Button disabled={busy} onClick={() => { setCategoryId(operation.vehicle.category.id); setCategoryDialogOpen(true); }} size="sm" type="button" variant="outline">Change category</Button></> : null}<Button onClick={returnToMovement} size="sm" type="button" variant="outline"><ArrowLeft />Back</Button></div></div> : null}
      </div> : null}
    </FramePanel></Frame>

    <Dialog onOpenChange={setPickerOpen} open={pickerOpen}><DialogContent>
      <DialogHeader><DialogTitle>Choose a vehicle</DialogTitle><DialogDescription>Search the registry and choose the vehicle for this operation.</DialogDescription></DialogHeader>
      <div className="flex flex-col gap-4"><div className="flex flex-col gap-1.5"><Label htmlFor="operation-vehicle-search">Search plate</Label><Input id="operation-vehicle-search" onChange={(event) => { setError(""); setSearch(event.target.value); setVehicleId(""); }} placeholder="Enter a plate number" value={search} /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor="operation-vehicle-select">Vehicle</Label><Select items={vehicles.map((vehicle) => ({ value: vehicle.id, label: `${vehicle.normalizedPlate} · ${vehicle.issuingCountry} · ${vehicle.category.name}${!vehicle.category.active || !vehicle.category.group.active ? " (inactive)" : ""}` }))} onValueChange={(value) => { setVehicleId(value ?? ""); if (value) setPickerOpen(false); }} value={vehicleId}><SelectTrigger className="w-full" id="operation-vehicle-select"><SelectValue placeholder="Choose a registry vehicle" /></SelectTrigger><SelectContent>{vehicles.map((vehicle) => <SelectItem key={vehicle.id} value={vehicle.id}>{vehicle.normalizedPlate} · {vehicle.issuingCountry} · {vehicle.category.name}{!vehicle.category.active || !vehicle.category.group.active ? " (inactive)" : ""}</SelectItem>)}</SelectContent></Select></div>
        {loadingVehicles ? <div aria-label="Loading vehicles" className="flex flex-col gap-2" role="status"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-2/3" /></div> : vehicles.length === 0 ? <p className="text-sm text-muted-foreground">No matching vehicles. Register it to continue.</p> : null}
      </div>
      <DialogFooter><Button onClick={() => setPickerOpen(false)} type="button" variant="outline">Cancel</Button></DialogFooter>
    </DialogContent></Dialog>

    <DriverMovementDialog
      busy={busy}
      direction={movementDirection}
      editing={editingMovement}
      onConfirm={(record) => void start(record)}
      onDirectionChange={setMovementDirection}
      onOpenChange={(open) => { setStartOpen(open); if (!open) onProgressChange?.(operation ? viewingMovement ? 2 : 3 : 1); }}
      open={startOpen}
      readOnly={movementReadOnly}
    />

    <Dialog onOpenChange={setCategoryDialogOpen} open={categoryDialogOpen}><DialogContent><DialogHeader><DialogTitle>Correct vehicle category</DialogTitle><DialogDescription>This updates the vehicle registry and this unpaid operation. The change is recorded in its audit history.</DialogDescription></DialogHeader><div className="flex flex-col gap-1.5"><Label htmlFor="operation-category">Vehicle category</Label><Select disabled={busy || vehicleQuery.isPending} items={categories.map((category) => ({ value: category.id, label: `${category.group.name} · ${category.name}` }))} onValueChange={(value) => setCategoryId(value ?? "")} value={categoryId}><SelectTrigger className="w-full" id="operation-category"><SelectValue placeholder={vehicleQuery.isPending ? "Loading categories…" : "Choose a category"} /></SelectTrigger><SelectContent>{categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.group.name} · {category.name}</SelectItem>)}</SelectContent></Select></div><DialogFooter><Button disabled={busy} onClick={() => setCategoryDialogOpen(false)} type="button" variant="outline">Cancel</Button><Button disabled={busy || !categoryId || categoryId === operation?.vehicle.category.id} onClick={() => void saveCategory()} type="button">{busy ? <LoaderCircle className="animate-spin" /> : null}Save category</Button></DialogFooter></DialogContent></Dialog>

    <Dialog onOpenChange={setRegisterOpen} open={registerOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>Register a vehicle</DialogTitle><DialogDescription>Enter the plate, issuing country and active category. Specifications are optional.</DialogDescription></DialogHeader>
      {categories.length === 0 ? <p className="text-sm text-muted-foreground">There are no active categories. Ask an administrator to activate one.</p> : <form className="flex flex-col gap-4" onSubmit={(event) => void register(event)}><div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5"><Label htmlFor="new-vehicle-plate">Plate number</Label><Input autoComplete="off" className="uppercase" id="new-vehicle-plate" onChange={(event) => updateVehicle("normalizedPlate", event.target.value.toUpperCase())} required value={newVehicle.normalizedPlate} /></div>
        <CountrySelect id="new-vehicle-country" onValueChange={(value) => updateVehicle("issuingCountry", value)} value={newVehicle.issuingCountry} />
        <div className="flex flex-col gap-1.5"><Label htmlFor="new-vehicle-category">Category</Label><Select items={categories.map((item) => ({ value: item.id, label: `${item.group.name} · ${item.name}` }))} onValueChange={(value) => updateVehicle("categoryId", value ?? "")} value={newVehicle.categoryId}><SelectTrigger className="w-full" id="new-vehicle-category"><SelectValue placeholder="Choose category" /></SelectTrigger><SelectContent>{categories.map((item) => <SelectItem key={item.id} value={item.id}>{item.group.name} · {item.name}</SelectItem>)}</SelectContent></Select></div>
      </div><details className="rounded-lg border border-border px-3 py-2"><summary className="cursor-pointer text-sm font-medium">Optional specifications</summary><div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5"><Label htmlFor="new-vehicle-weight">Gross weight (tonnes)</Label><Input id="new-vehicle-weight" inputMode="decimal" onChange={(event) => updateVehicle("grossWeight", event.target.value)} value={newVehicle.grossWeight} /></div><div className="flex flex-col gap-1.5"><Label htmlFor="new-vehicle-axles">Axle count</Label><Input id="new-vehicle-axles" inputMode="numeric" onChange={(event) => updateVehicle("axleCount", event.target.value)} value={newVehicle.axleCount} /></div><div className="flex flex-col gap-1.5"><Label htmlFor="new-vehicle-seats">Seating capacity</Label><Input id="new-vehicle-seats" inputMode="numeric" onChange={(event) => updateVehicle("seatingCapacity", event.target.value)} value={newVehicle.seatingCapacity} /></div><div className="flex flex-col gap-1.5"><Label htmlFor="new-vehicle-usage">Usage</Label><Input id="new-vehicle-usage" onChange={(event) => updateVehicle("vehicleUsage", event.target.value)} value={newVehicle.vehicleUsage} /></div><div className="flex flex-col gap-1.5"><Label htmlFor="new-vehicle-trailer">Trailer configuration</Label><Input id="new-vehicle-trailer" onChange={(event) => updateVehicle("trailerConfiguration", event.target.value)} value={newVehicle.trailerConfiguration} /></div>
      </div></details><DialogFooter><Button disabled={registerMutation.isPending} onClick={() => setRegisterOpen(false)} type="button" variant="outline">Cancel</Button><Button disabled={registerMutation.isPending || !newVehicle.normalizedPlate || !newVehicle.issuingCountry || !newVehicle.categoryId} type="submit">{registerMutation.isPending ? <LoaderCircle className="animate-spin" /> : <CheckCircle2 />}Save vehicle</Button></DialogFooter></form>}
    </DialogContent></Dialog>

  </OperatorPageContent>;
}
