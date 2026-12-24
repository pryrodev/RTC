"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, FileImage, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CountrySelect } from "@/components/operator/country-select";
import { SignaturePad, SignaturePadArea, SignaturePadClear, SignaturePadControls, SignaturePadPlaceholder, SignaturePadUndo, type SignaturePadStroke } from "@/components/reui/signature-pad";
import { lookupRecordedDriver, type RecordedDriver } from "@/features/operator/drivers/api";
import type { CreateOperatorOperationInput } from "@/features/operator/operations/types";
import { prepareDocumentScanner, scanDocumentInBrowser } from "@/modules/ocr/document-browser";

export type DriverMovementRecord = CreateOperatorOperationInput["driverRecord"];

type Props = {
  open: boolean;
  direction: "ENTRY" | "EXIT";
  editing: boolean;
  busy: boolean;
  readOnly: boolean;
  onDirectionChange: (direction: "ENTRY" | "EXIT") => void;
  onOpenChange: (open: boolean) => void;
  onConfirm: (record: DriverMovementRecord) => void;
};

export function DriverMovementDialog({ open, direction, editing, busy, readOnly, onDirectionChange, onOpenChange, onConfirm }: Props) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const scanController = useRef<AbortController | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [documentType, setDocumentType] = useState<DriverMovementRecord["documentType"]>("NATIONAL_ID");
  const [exitCarriesGoods, setExitCarriesGoods] = useState<boolean | null>(null);
  const [fullName, setFullName] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [placeOfIssue, setPlaceOfIssue] = useState("");
  const [sex, setSex] = useState<"M" | "F" | "X" | "">("");
  const [nationality, setNationality] = useState("");
  const [issuingState, setIssuingState] = useState("");
  const [issuingAuthority, setIssuingAuthority] = useState("");
  const [issuingCountry, setIssuingCountry] = useState("");
  const [cargoDescription, setCargoDescription] = useState("");
  const [goodsCategory, setGoodsCategory] = useState("");
  const [cargoQuantity, setCargoQuantity] = useState("");
  const [cargoGrossWeight, setCargoGrossWeight] = useState("");
  const [countryOfOrigin, setCountryOfOrigin] = useState("");
  const [countryOfDispatch, setCountryOfDispatch] = useState("");
  const [importerName, setImporterName] = useState("");
  const [importerTin, setImporterTin] = useState("");
  const [signatureStrokes, setSignatureStrokes] = useState<SignaturePadStroke[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState("");
  const [error, setError] = useState("");
  const [scanComplete, setScanComplete] = useState(false);
  const [savedDriver, setSavedDriver] = useState<RecordedDriver | null>(null);
  const [savedDriverState, setSavedDriverState] = useState<"idle" | "checking" | "found" | "not-found" | "error">("idle");
  const [needsSavedLookup, setNeedsSavedLookup] = useState(false);

  const cargoMovement = direction === "ENTRY" ? "IMPORT" : exitCarriesGoods === true ? "EXPORT" : "NONE";
  const totalSteps = direction === "EXIT" && exitCarriesGoods === false ? 2 : 3;

  useEffect(() => {
    if (!open || readOnly) return;
    void prepareDocumentScanner().catch(() => undefined);
  }, [open, readOnly]);

  useEffect(() => {
    if (!open || !scanComplete || !needsSavedLookup || documentNumber.trim().length < 3 || !issuingCountry) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSavedDriverState("checking");
      void lookupRecordedDriver({ lookupBy: "document", documentType, documentNumber, issuingCountry }, controller.signal)
        .then(({ driver }) => {
          if (controller.signal.aborted) return;
          if (driver) {
            setSavedDriver(driver);
            setSavedDriverState("found");
            setFullName((current) => current.trim() ? current : driver.identity.fullName);
            setDocumentNumber((current) => current.trim() ? current : driver.identity.documentNumber);
            setDateOfBirth((current) => current || driver.identity.dateOfBirth || "");
            setPlaceOfIssue((current) => current.trim() ? current : driver.identity.placeOfIssue ?? "");
            setSex((current) => current || driver.identity.sex || "");
            setNationality((current) => current.trim() ? current : driver.identity.nationality ?? "");
            setIssuingState((current) => current.trim() ? current : driver.identity.issuingState ?? "");
            setIssuingAuthority((current) => current.trim() ? current : driver.identity.issuingAuthority ?? "");
            setIssuingCountry((current) => current || driver.identity.issuingCountry);
          } else {
            setSavedDriver(null);
            setSavedDriverState("not-found");
          }
          setNeedsSavedLookup(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) { setSavedDriverState("error"); setNeedsSavedLookup(false); }
        });
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [documentNumber, documentType, issuingCountry, needsSavedLookup, open, scanComplete]);

  function clearForm() {
    scanController.current?.abort();
    scanController.current = null;
    setStep(1); setDocumentType("NATIONAL_ID"); setExitCarriesGoods(null); setFullName(""); setDocumentNumber(""); setDateOfBirth(""); setPlaceOfIssue(""); setSex(""); setNationality(""); setIssuingState(""); setIssuingAuthority(""); setIssuingCountry(""); setCargoDescription(""); setGoodsCategory(""); setCargoQuantity(""); setCargoGrossWeight(""); setCountryOfOrigin(""); setCountryOfDispatch(""); setImporterName(""); setImporterTin(""); setSignatureStrokes([]); setScanning(false); setScanStatus(""); setError(""); setScanComplete(false); setSavedDriver(null); setSavedDriverState("idle"); setNeedsSavedLookup(false);
  }

  async function scanDocument(file: File) {
    setError(""); setScanning(true); setScanStatus("Preparing scanner on this device…"); setScanComplete(false); setSavedDriver(null); setSavedDriverState("idle"); setNeedsSavedLookup(false);
    const controller = new AbortController();
    scanController.current = controller;
    try {
      const result = await scanDocumentInBrowser(file, documentType, (stage) => {
        setScanStatus(stage === "loading-paddle" ? "Preparing scanner on this device…"
          : stage === "paddle" ? "Scanning document…"
            : stage === "focused-crops" ? "Checking focused text areas…"
              : "Trying a second text reader…");
      }, controller.signal);
      if (typeof result.fullName === "string" && result.fullName) setFullName(result.fullName);
      if (typeof result.documentNumber === "string" && result.documentNumber) setDocumentNumber(result.documentNumber);
      if (typeof result.dateOfBirth === "string" && result.dateOfBirth) setDateOfBirth(result.dateOfBirth);
      if (typeof result.placeOfIssue === "string" && result.placeOfIssue) setPlaceOfIssue(result.placeOfIssue);
      if (result.sex === "M" || result.sex === "F" || result.sex === "X") setSex(result.sex);
      if (typeof result.nationality === "string" && result.nationality) setNationality(result.nationality);
      if (typeof result.issuingState === "string" && result.issuingState) setIssuingState(result.issuingState);
      if (typeof result.issuingAuthority === "string" && result.issuingAuthority) setIssuingAuthority(result.issuingAuthority);
      if (typeof result.issuingCountry === "string" && result.issuingCountry) setIssuingCountry(result.issuingCountry);
      setNeedsSavedLookup(!result.fullName || !result.documentNumber || !result.dateOfBirth || !result.placeOfIssue || !result.sex || !(result.issuingCountry || issuingCountry));
      setScanComplete(true);
      if (!result.fullName && !result.documentNumber && !result.dateOfBirth && !result.placeOfIssue && !result.sex && !result.nationality && !result.issuingState && !result.issuingAuthority) setError("No fields were read clearly. Enter them from the document or try a clearer photo.");
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setError("Document scanning could not finish on this device. Enter the details manually or try a clearer photo.");
    } finally {
      if (scanController.current === controller) { scanController.current = null; setScanning(false); setScanStatus(""); }
      if (cameraInput.current) cameraInput.current.value = "";
      if (galleryInput.current) galleryInput.current.value = "";
    }
  }

  function confirm() {
    if (!fullName.trim() || !documentNumber.trim() || !issuingCountry || signatureStrokes.length === 0) return;
    if (cargoMovement !== "NONE" && (!cargoDescription.trim() || !goodsCategory.trim() || !cargoQuantity.trim() || !cargoGrossWeight.trim())) return;
    if (cargoMovement === "IMPORT" && (!countryOfOrigin || !countryOfDispatch || !importerName.trim() || !importerTin.trim())) return;
    const identity = { fullName: fullName.trim(), documentType, documentNumber: documentNumber.trim().toUpperCase(), ...(dateOfBirth ? { dateOfBirth } : {}), ...(placeOfIssue.trim() ? { placeOfIssue: placeOfIssue.trim() } : {}), ...(sex ? { sex } : {}), ...(nationality.trim() ? { nationality: nationality.trim().toUpperCase() } : {}), ...(issuingState.trim() ? { issuingState: issuingState.trim().toUpperCase() } : {}), ...(issuingAuthority.trim() ? { issuingAuthority: issuingAuthority.trim() } : {}), issuingCountry, signatureStrokes };
    if (cargoMovement === "NONE") {
      onConfirm({ ...identity, cargoMovement: "NONE" });
      return;
    }
    const cargo = { cargoDescription: cargoDescription.trim(), goodsCategory: goodsCategory.trim(), cargoQuantity: cargoQuantity.trim(), cargoGrossWeight: cargoGrossWeight.trim() };
    if (cargoMovement === "EXPORT") {
      onConfirm({ ...identity, ...cargo, cargoMovement: "EXPORT" });
      return;
    }
    onConfirm({ ...identity, ...cargo, cargoMovement: "IMPORT", countryOfOrigin, countryOfDispatch, importerName: importerName.trim(), importerTin: importerTin.trim() });
  }

  const detailsReady = fullName.trim().length >= 2 && documentNumber.trim().length >= 3 && Boolean(issuingCountry)
    && (documentType !== "NATIONAL_ID" || (Boolean(dateOfBirth) && Boolean(placeOfIssue.trim()) && Boolean(sex)))
    && (direction !== "EXIT" || exitCarriesGoods !== null);
  const cargoReady = cargoMovement === "NONE" || (Boolean(cargoDescription.trim() && goodsCategory.trim() && cargoQuantity.trim() && cargoGrossWeight.trim())
    && (cargoMovement !== "IMPORT" || (countryOfOrigin && countryOfDispatch && importerName.trim() && importerTin.trim())));
  const signatureReady = signatureStrokes.length > 0;

  return (
    <Dialog onOpenChange={(next) => { onOpenChange(next); if (!next) clearForm(); }} open={open}>
      <DialogContent className="max-h-[min(92dvh,48rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{readOnly ? "Movement recorded" : editing && step === 1 ? "Update movement details" : step === 1 ? "Driver details" : step === 2 ? direction === "ENTRY" ? "Import details" : "Export details" : "Driver signature"}</DialogTitle>
          <DialogDescription>{readOnly ? "This movement cannot be changed because the border fee has already been calculated." : editing && step === 1 ? `Step 1 of ${totalSteps} - Review driver details for this ${direction === "ENTRY" ? "entry" : "exit"}.` : step === 1 ? `Step 1 of ${totalSteps} - Scan the driver document and review the details for this ${direction === "ENTRY" ? "entry" : "exit"}.` : step === 2 ? direction === "ENTRY" ? "Step 2 of 3 - Record the goods being imported." : "Step 2 of 3 - Record the goods being carried out of the country." : `Step ${totalSteps} of ${totalSteps} - Ask the driver to sign, then record the movement.`}</DialogDescription>
        </DialogHeader>

        {readOnly ? (
          <div className="flex flex-col gap-1.5"><Label htmlFor="operation-movement">Movement</Label><Select disabled={readOnly || busy} items={[{ value: "ENTRY", label: "Entry" }, { value: "EXIT", label: "Exit" }]} onValueChange={(value) => onDirectionChange(value === "EXIT" ? "EXIT" : "ENTRY")} value={direction}><SelectTrigger className="w-full" id="operation-movement"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ENTRY">Entry</SelectItem><SelectItem value="EXIT">Exit</SelectItem></SelectContent></Select></div>
        ) : step === 1 ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5"><Label htmlFor="operation-movement">Movement</Label><Select disabled={busy || scanning} items={[{ value: "ENTRY", label: "Entry" }, { value: "EXIT", label: "Exit" }]} onValueChange={(value) => { onDirectionChange(value === "EXIT" ? "EXIT" : "ENTRY"); setExitCarriesGoods(null); setError(""); }} value={direction}><SelectTrigger className="w-full" id="operation-movement"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ENTRY">Entry</SelectItem><SelectItem value="EXIT">Exit</SelectItem></SelectContent></Select></div>
            {direction === "EXIT" ? <div className="flex flex-col gap-1.5"><Label htmlFor="exit-goods">Goods</Label><Select disabled={busy || scanning} onValueChange={(value) => { setExitCarriesGoods(value === "YES"); setError(""); }} value={exitCarriesGoods === null ? "" : exitCarriesGoods ? "YES" : "NO"}><SelectTrigger className="w-full" id="exit-goods"><SelectValue placeholder="Choose whether goods are being carried out" /></SelectTrigger><SelectContent><SelectItem value="NO">No goods</SelectItem><SelectItem value="YES">Carrying goods out of the country</SelectItem></SelectContent></Select></div> : null}
            <div className="flex flex-col gap-1.5"><Label htmlFor="driver-document-type">Driver document</Label><Select disabled={busy || scanning} items={[{ value: "NATIONAL_ID", label: "National ID" }, { value: "PASSPORT", label: "Passport" }]} onValueChange={(value) => { setDocumentType(value === "PASSPORT" ? "PASSPORT" : "NATIONAL_ID"); setFullName(""); setDocumentNumber(""); setDateOfBirth(""); setPlaceOfIssue(""); setSex(""); setNationality(""); setIssuingState(""); setIssuingAuthority(""); setSavedDriver(null); setSavedDriverState("idle"); setScanComplete(false); }} value={documentType}><SelectTrigger className="w-full" id="driver-document-type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="NATIONAL_ID">National ID</SelectItem><SelectItem value="PASSPORT">Passport</SelectItem></SelectContent></Select></div>
            <div className="flex flex-wrap gap-2">
              <input accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void scanDocument(file); }} ref={cameraInput} type="file" />
              <input accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void scanDocument(file); }} ref={galleryInput} type="file" />
              <Button disabled={busy || scanning} onClick={() => cameraInput.current?.click()} type="button" variant="outline">{scanning ? <LoaderCircle className="animate-spin" /> : <Camera />}Scan document</Button>
              <Button disabled={busy || scanning} onClick={() => galleryInput.current?.click()} type="button" variant="outline"><FileImage />Choose photo</Button>
            </div>
            {scanning ? <p className="text-sm text-muted-foreground" role="status">{scanStatus}</p> : scanComplete ? <p className="text-xs text-muted-foreground">Check and correct every field. The document photo is discarded after scanning.</p> : <p className="text-xs text-muted-foreground">Fill most of the frame with the document. Keep every edge visible and avoid glare.</p>}
            {savedDriverState === "checking" ? <p className="text-xs text-muted-foreground" role="status">Checking saved driver records…</p> : savedDriverState === "found" && savedDriver ? <p className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground" role="status">Saved details loaded for {savedDriver.identity.fullName}. Check them against the document before continuing.</p> : savedDriverState === "error" ? <p className="text-xs text-muted-foreground" role="status">Saved driver lookup is unavailable. Continue by reviewing the scanned details.</p> : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="driver-full-name">Full name</Label><Input autoComplete="off" id="driver-full-name" maxLength={160} onChange={(event) => setFullName(event.target.value)} placeholder="Enter the name shown on the document" value={fullName} /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="driver-document-number">{documentType === "PASSPORT" ? "Passport number" : "National ID number"}</Label><Input autoComplete="off" id="driver-document-number" maxLength={64} onChange={(event) => { setDocumentNumber(event.target.value.toUpperCase()); setSavedDriver(null); setSavedDriverState("idle"); }} placeholder={documentType === "PASSPORT" ? "Enter the passport number" : "Enter the national ID number"} value={documentNumber} /></div>
              <CountrySelect id="driver-issuing-country" onValueChange={(value) => { setIssuingCountry(value); setSavedDriver(null); setSavedDriverState("idle"); }} value={issuingCountry} />
              <div className="flex flex-col gap-1.5"><Label htmlFor="driver-date-of-birth">Date of birth{documentType === "PASSPORT" ? " (if shown)" : ""}</Label><Input autoComplete="bday" id="driver-date-of-birth" max={new Date().toISOString().slice(0, 10)} onChange={(event) => setDateOfBirth(event.target.value)} type="date" value={dateOfBirth} /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="driver-sex">Sex shown on document{documentType === "PASSPORT" ? " (if shown)" : ""}</Label><Select onValueChange={(value) => setSex(value === "M" || value === "F" || value === "X" ? value : "")} value={sex}><SelectTrigger className="w-full" id="driver-sex"><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent><SelectItem value="M">M</SelectItem><SelectItem value="F">F</SelectItem><SelectItem value="X">X</SelectItem></SelectContent></Select></div>
              <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="driver-place-of-issue">Place of issue{documentType === "PASSPORT" ? " (if shown)" : ""}</Label><Input autoComplete="off" id="driver-place-of-issue" maxLength={120} onChange={(event) => setPlaceOfIssue(event.target.value)} placeholder="Enter the place shown on the document" value={placeOfIssue} /></div>
              {documentType === "PASSPORT" ? <>
                <div className="flex flex-col gap-1.5"><Label htmlFor="driver-nationality">Nationality (passport code)</Label><Input autoComplete="off" id="driver-nationality" maxLength={3} onChange={(event) => setNationality(event.target.value.toUpperCase())} placeholder="3-letter code" value={nationality} /></div>
                <div className="flex flex-col gap-1.5"><Label htmlFor="driver-issuing-state">Issuing state (passport code)</Label><Input autoComplete="off" id="driver-issuing-state" maxLength={3} onChange={(event) => setIssuingState(event.target.value.toUpperCase())} placeholder="3-letter code" value={issuingState} /></div>
                <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="driver-issuing-authority">Issuing authority (if shown)</Label><Input autoComplete="off" id="driver-issuing-authority" maxLength={120} onChange={(event) => setIssuingAuthority(event.target.value)} placeholder="Enter the authority shown on the passport" value={issuingAuthority} /></div>
              </> : null}
            </div>
            {error ? <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-foreground" role="status">{error}</p> : null}
          </div>
        ) : step === 2 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="cargo-description">Cargo description</Label><Input autoComplete="off" id="cargo-description" maxLength={500} onChange={(event) => setCargoDescription(event.target.value)} placeholder="What goods are being transported?" value={cargoDescription} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="goods-category">Goods category</Label><Input autoComplete="off" id="goods-category" maxLength={120} onChange={(event) => setGoodsCategory(event.target.value)} placeholder="For example, electronics or food" value={goodsCategory} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="cargo-quantity">Quantity</Label><Input autoComplete="off" id="cargo-quantity" maxLength={80} onChange={(event) => setCargoQuantity(event.target.value)} placeholder="Number of packages/items" value={cargoQuantity} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="cargo-gross-weight">Cargo gross weight</Label><Input autoComplete="off" id="cargo-gross-weight" maxLength={40} onChange={(event) => setCargoGrossWeight(event.target.value)} placeholder="Include unit, e.g. 120 kg" value={cargoGrossWeight} /></div>
            {direction === "ENTRY" ? <>
              <div className="flex flex-col gap-1.5"><Label htmlFor="importer-name">Importer name</Label><Input autoComplete="off" id="importer-name" maxLength={160} onChange={(event) => setImporterName(event.target.value)} value={importerName} /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="importer-tin">Importer TIN</Label><Input autoComplete="off" id="importer-tin" maxLength={64} onChange={(event) => setImporterTin(event.target.value)} value={importerTin} /></div>
              <CountrySelect id="country-of-origin" label="Country of origin" onValueChange={setCountryOfOrigin} value={countryOfOrigin} />
              <CountrySelect id="country-of-dispatch" label="Country of dispatch" onValueChange={setCountryOfDispatch} value={countryOfDispatch} />
            </> : null}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <Label>Driver signature</Label>
            <SignaturePad onValueChange={setSignatureStrokes} value={signatureStrokes} className="relative block min-h-40 overflow-hidden rounded-lg border border-input bg-background text-foreground">
              <SignaturePadControls className="end-2 top-2"><SignaturePadUndo /><SignaturePadClear /></SignaturePadControls>
              <SignaturePadArea className="min-h-40 touch-none" />
              <SignaturePadPlaceholder className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">Sign here</SignaturePadPlaceholder>
            </SignaturePad>
            <p className="text-xs text-muted-foreground">The signature is saved with this movement. Ask the driver to sign in the box above.</p>
            {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          </div>
        )}

        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {readOnly ? <Button disabled={busy} onClick={() => onOpenChange(false)} type="button" variant="outline"><ArrowLeft />Back</Button> : step === 1 ? <Button disabled={busy || scanning} onClick={() => onOpenChange(false)} type="button" variant="outline">Cancel</Button> : <Button disabled={busy} onClick={() => setStep(step === 3 ? direction === "EXIT" && exitCarriesGoods === false ? 1 : 2 : 1)} type="button" variant="outline"><ArrowLeft />Back</Button>}
          {readOnly ? null : step === 1 ? <Button disabled={!detailsReady || busy || scanning} onClick={() => { setError(""); setStep(direction === "EXIT" && exitCarriesGoods === false ? 3 : 2); }} type="button">Continue<ArrowRight /></Button> : step === 2 ? <Button disabled={!Boolean(cargoReady) || busy} onClick={() => setStep(3)} type="button">Continue<ArrowRight /></Button> : <Button disabled={!signatureReady || busy} onClick={confirm} type="button">{busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}{busy ? editing ? "Saving movement…" : "Recording movement…" : editing ? "Save movement" : `Record ${direction === "ENTRY" ? "entry" : "exit"}`}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
