"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, FileImage, LoaderCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CountrySelect } from "@/components/operator/country-select";
import { SignaturePad, SignaturePadArea, SignaturePadClear, SignaturePadControls, SignaturePadPlaceholder, SignaturePadUndo, type SignaturePadStroke } from "@/components/reui/signature-pad";

export type DriverMovementRecord = {
  fullName: string;
  documentType: "NATIONAL_ID" | "PASSPORT";
  documentNumber: string;
  issuingCountry: string;
  signatureStrokes: SignaturePadStroke[];
};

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
  const [step, setStep] = useState<1 | 2>(1);
  const [documentType, setDocumentType] = useState<DriverMovementRecord["documentType"]>("NATIONAL_ID");
  const [fullName, setFullName] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [issuingCountry, setIssuingCountry] = useState("");
  const [signatureStrokes, setSignatureStrokes] = useState<SignaturePadStroke[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [scanComplete, setScanComplete] = useState(false);

  function clearForm() {
    scanController.current?.abort();
    scanController.current = null;
    setStep(1); setDocumentType("NATIONAL_ID"); setFullName(""); setDocumentNumber(""); setIssuingCountry(""); setSignatureStrokes([]); setScanning(false); setError(""); setScanComplete(false);
  }

  async function scanDocument(file: File) {
    setError(""); setScanning(true); setScanComplete(false);
    const controller = new AbortController();
    scanController.current = controller;
    try {
      const form = new FormData();
      form.set("documentType", documentType);
      form.set("image", file);
      const response = await fetch("/api/operator/ocr/document", { method: "POST", body: form, cache: "no-store", signal: controller.signal });
      const body = await response.text();
      let result: { fullName?: unknown; documentNumber?: unknown; error?: unknown };
      try {
        const parsed: unknown = JSON.parse(body);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid response shape.");
        result = parsed as typeof result;
      } catch {
        throw new Error(response.ok
          ? "Document scan returned an unreadable response. Enter the details manually or try again."
          : `Document scanning is unavailable (HTTP ${response.status}). Enter the details manually or try again.`);
      }
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Document scan could not be completed.");
      if (typeof result.fullName === "string" && result.fullName) setFullName(result.fullName);
      if (typeof result.documentNumber === "string" && result.documentNumber) setDocumentNumber(result.documentNumber);
      setScanComplete(true);
      if (!result.fullName && !result.documentNumber) setError("No fields were read clearly. Enter them from the document or try a clearer photo.");
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(cause instanceof Error ? cause.message : "Document scan could not be completed.");
    } finally {
      if (scanController.current === controller) { scanController.current = null; setScanning(false); }
      if (cameraInput.current) cameraInput.current.value = "";
      if (galleryInput.current) galleryInput.current.value = "";
    }
  }

  function confirm() {
    if (!fullName.trim() || !documentNumber.trim() || !issuingCountry || signatureStrokes.length === 0) return;
    onConfirm({ fullName: fullName.trim(), documentType, documentNumber: documentNumber.trim().toUpperCase(), issuingCountry, signatureStrokes });
  }

  const detailsReady = fullName.trim().length >= 2 && documentNumber.trim().length >= 3 && Boolean(issuingCountry);
  const signatureReady = signatureStrokes.length > 0;

  return (
    <Dialog onOpenChange={(next) => { onOpenChange(next); if (!next) clearForm(); }} open={open}>
      <DialogContent className="max-h-[min(92dvh,48rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{readOnly ? "Movement recorded" : editing && step === 1 ? "Update movement details" : step === 1 ? "Driver details" : "Driver signature"}</DialogTitle>
          <DialogDescription>{readOnly ? "This movement can’t be changed because the border fee has already been calculated." : editing && step === 1 ? `Step 1 of 2 · Rescan and review the driver's details for this ${direction === "ENTRY" ? "entry" : "exit"}.` : step === 1 ? `Step 1 of 2 · Scan the driver's document, then review the extracted details for this ${direction === "ENTRY" ? "entry" : "exit"}.` : "Step 2 of 2 · Ask the driver to sign, then record the movement."}</DialogDescription>
        </DialogHeader>

        {readOnly ? (
          <div className="flex flex-col gap-1.5"><Label htmlFor="operation-movement">Movement</Label><Select disabled={readOnly || busy} items={[{ value: "ENTRY", label: "Entry" }, { value: "EXIT", label: "Exit" }]} onValueChange={(value) => onDirectionChange(value === "EXIT" ? "EXIT" : "ENTRY")} value={direction}><SelectTrigger className="w-full" id="operation-movement"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ENTRY">Entry</SelectItem><SelectItem value="EXIT">Exit</SelectItem></SelectContent></Select></div>
        ) : step === 1 ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5"><Label htmlFor="operation-movement">Movement</Label><Select disabled={busy || scanning} items={[{ value: "ENTRY", label: "Entry" }, { value: "EXIT", label: "Exit" }]} onValueChange={(value) => onDirectionChange(value === "EXIT" ? "EXIT" : "ENTRY")} value={direction}><SelectTrigger className="w-full" id="operation-movement"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ENTRY">Entry</SelectItem><SelectItem value="EXIT">Exit</SelectItem></SelectContent></Select></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="driver-document-type">Driver document</Label><Select disabled={busy || scanning} items={[{ value: "NATIONAL_ID", label: "National ID" }, { value: "PASSPORT", label: "Passport" }]} onValueChange={(value) => { setDocumentType(value === "PASSPORT" ? "PASSPORT" : "NATIONAL_ID"); setFullName(""); setDocumentNumber(""); setScanComplete(false); }} value={documentType}><SelectTrigger className="w-full" id="driver-document-type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="NATIONAL_ID">National ID</SelectItem><SelectItem value="PASSPORT">Passport</SelectItem></SelectContent></Select></div>
            <div className="flex flex-wrap gap-2">
              <input accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void scanDocument(file); }} ref={cameraInput} type="file" />
              <input accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void scanDocument(file); }} ref={galleryInput} type="file" />
              <Button disabled={busy || scanning} onClick={() => cameraInput.current?.click()} type="button" variant="outline">{scanning ? <LoaderCircle className="animate-spin" /> : <Camera />}Scan document</Button>
              <Button disabled={busy || scanning} onClick={() => galleryInput.current?.click()} type="button" variant="outline"><FileImage />Choose photo</Button>
              {scanComplete ? <Button disabled={busy || scanning} onClick={() => { setError(""); cameraInput.current?.click(); }} size="icon" type="button" variant="ghost" aria-label="Scan another photo"><RotateCcw /></Button> : null}
            </div>
            {scanning ? <p className="text-sm text-muted-foreground" role="status">Reading document on this server…</p> : scanComplete ? <p className="text-xs text-muted-foreground">Check and correct every field. The document photo is discarded after scanning.</p> : <p className="text-xs text-muted-foreground">Take a photo or choose one from the gallery. Only the fields you confirm are recorded.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="driver-full-name">Full name</Label><Input autoComplete="off" id="driver-full-name" maxLength={160} onChange={(event) => setFullName(event.target.value)} placeholder="Enter the name shown on the document" value={fullName} /></div>
              <div className="flex flex-col gap-1.5"><Label htmlFor="driver-document-number">Document number</Label><Input autoComplete="off" id="driver-document-number" maxLength={64} onChange={(event) => setDocumentNumber(event.target.value.toUpperCase())} placeholder="Enter the document number" value={documentNumber} /></div>
              <CountrySelect id="driver-issuing-country" onValueChange={setIssuingCountry} value={issuingCountry} />
            </div>
            {error ? <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-foreground" role="status">{error}</p> : null}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="rounded-md border border-border bg-muted/40 p-3 text-sm"><p className="font-medium">{fullName}</p><p className="mt-1 text-muted-foreground">{documentType === "PASSPORT" ? "Passport" : "National ID"} · {documentNumber} · {issuingCountry}</p></div>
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
          {readOnly ? <Button disabled={busy} onClick={() => onOpenChange(false)} type="button" variant="outline"><ArrowLeft />Back</Button> : step === 1 ? <Button disabled={busy || scanning} onClick={() => onOpenChange(false)} type="button" variant="outline">Cancel</Button> : <Button disabled={busy} onClick={() => setStep(1)} type="button" variant="outline"><ArrowLeft />Back</Button>}
          {readOnly ? null : step === 1 ? <Button disabled={!detailsReady || busy || scanning} onClick={() => { setError(""); setStep(2); }} type="button">Continue<ArrowRight /></Button> : <Button disabled={!signatureReady || busy} onClick={confirm} type="button">{busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}{busy ? editing ? "Saving movement…" : "Recording movement…" : editing ? "Save movement" : `Record ${direction === "ENTRY" ? "entry" : "exit"}`}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
