"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ArrowRight, Camera, Flashlight, ImagePlus, Keyboard, LoaderCircle, ScanLine, SwitchCamera, Trash2, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CountrySelect } from "@/components/operator/country-select";
import { countryOptions } from "@/lib/countries";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { useOperatorPageHeading } from "../operator-page-heading";
import { OperationProgress } from "@/components/operator/operation-progress";
import NewOperationWorkflow from "@/app/operator/operations/new/workflow";
import { useReadPlate } from "@/features/operator/ocr/hooks/use-read-plate";
import { useOperatorVehicles } from "@/features/operator/vehicles/hooks/use-operator-vehicles";
import type { PlateCandidate } from "@/features/operator/ocr/types";

const maxImageBytes = 8 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
type CameraOption = { deviceId: string; label: string };
type CameraCapabilities = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number }; torch?: boolean; focusMode?: string[] };
export default function VehicleScanWorkspace({ scope, embedded = false, onOperationStarted, onOperationUpdated, onOperationCompleted, currentStep, onWorkflowStepChange }: { scope: { userId: string; borderPostId: string }; embedded?: boolean; onOperationStarted?: () => void; onOperationUpdated?: () => void; onOperationCompleted?: () => void; currentStep?: number; onWorkflowStepChange?: (step: number) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const operationBlockRef = useRef<HTMLElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageUrlRef = useRef<string | null>(null);
  const imageBlobRef = useRef<Blob | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [detailsConfirmed, setDetailsConfirmed] = useState(false);
  const [workflowMounted, setWorkflowMounted] = useState(false);
  const [standaloneStep, setStandaloneStep] = useState(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraOptions, setCameraOptions] = useState<CameraOption[]>([]);
  const [cameraChoice, setCameraChoice] = useState("environment");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [plate, setPlate] = useState("");
  const [country, setCountry] = useState("");
  const [registryLookupRequested, setRegistryLookupRequested] = useState(false);
  const [candidates, setCandidates] = useState<PlateCandidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState(0);
  const [source, setSource] = useState<"OCR" | "MANUAL">("MANUAL");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const readPlateMutation = useReadPlate();
  const busy = readPlateMutation.isPending;
  const registryLookupEnabled = registryLookupRequested && /^[A-Za-z0-9\s-]{2,40}$/.test(plate.trim());
  const registryLookup = useOperatorVehicles(scope, { search: plate, exact: true }, { enabled: registryLookupEnabled });
  const registryMatches = registryLookup.data?.items ?? [];
  const matchedCountry = registryLookupEnabled && registryLookup.isSuccess && registryMatches.length === 1 ? registryMatches[0]!.issuingCountry : "";
  const resolvedCountry = country || matchedCountry;
  const countryMatch = registryMatches.find((vehicle) => vehicle.issuingCountry === resolvedCountry);
  const [zoom, setZoom] = useState<number | null>(null);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(null);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const workflowStep = currentStep ?? standaloneStep;
  const setWorkflowStep = onWorkflowStepChange ?? setStandaloneStep;

  useEffect(() => {
    mountedRef.current = true;
    const refreshCameras = () => navigator.mediaDevices?.enumerateDevices().then((devices) => {
      if (mountedRef.current) setCameraOptions(devices.filter((device) => device.kind === "videoinput").map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Camera ${index + 1}` })));
    }).catch(() => undefined);
    void refreshCameras();
    navigator.mediaDevices?.addEventListener?.("devicechange", refreshCameras);
    return () => {
      mountedRef.current = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
      navigator.mediaDevices?.removeEventListener?.("devicechange", refreshCameras);
    };
  }, []);

  function clearRecognition() {
    setCandidates([]); setSelectedCandidate(0); setSource("MANUAL"); setRegistryLookupRequested(false); setCountry("");
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false); setZoom(null); setZoomRange(null); setTorchAvailable(false); setTorchOn(false);
  }

  async function startCamera(choice = cameraChoice) {
    setError(""); setNotice("");
    if (!navigator.mediaDevices?.getUserMedia) { setError("Camera access is unavailable here. Choose a photo or use manual identification."); return; }
    stopCamera(); setCameraBusy(true);
    let stream: MediaStream | null = null;
    try {
      const video: MediaTrackConstraints = choice === "environment" || choice === "user"
        ? { facingMode: { ideal: choice }, width: { ideal: 1920 }, height: { ideal: 1080 } }
        : { deviceId: { exact: choice }, width: { ideal: 1920 }, height: { ideal: 1080 } };
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
      if (!mountedRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as CameraCapabilities | undefined;
      if (caps?.focusMode?.includes("continuous")) void track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => undefined);
      if (caps?.zoom) { setZoomRange({ min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step ?? 0.1 }); setZoom(caps.zoom.min); }
      setTorchAvailable(Boolean(caps?.torch));
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setCameraActive(true);
      await navigator.mediaDevices.enumerateDevices().then((devices) => setCameraOptions(devices.filter((device) => device.kind === "videoinput").map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Camera ${index + 1}` }))));
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (streamRef.current === stream) streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      if (mountedRef.current) setError("Camera permission or initialization failed. Check browser permission, then choose a photo or identify the vehicle manually.");
    } finally { if (mountedRef.current) setCameraBusy(false); }
  }

  async function applyZoom(value: number) {
    setZoom(value);
    const track = streamRef.current?.getVideoTracks()[0];
    if (track) await track.applyConstraints({ advanced: [{ zoom: value } as MediaTrackConstraintSet] }).catch(() => undefined);
  }

  async function toggleTorch() {
    const next = !torchOn;
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try { await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] }); setTorchOn(next); }
    catch { setError("Flashlight control is not supported by this camera."); }
  }

  async function captureFrame() {
    const video = videoRef.current;
    if (!video || video.videoWidth < 320 || video.videoHeight < 160) { setError("The camera image is not ready or is too small. Wait for a clear preview and try again."); return; }
    const canvas = document.createElement("canvas"); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) { setError("Could not capture this frame. Choose a photo or use manual identification."); return; }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) { setError("Could not capture this frame. Choose a photo or use manual identification."); return; }
    await setImage(blob); stopCamera();
  }

  async function validateImage(blob: Blob) {
    if (!allowedImageTypes.has(blob.type)) throw new Error("Choose a JPEG, PNG or WebP image.");
    if (!blob.size || blob.size > maxImageBytes) throw new Error("Choose an image smaller than 8 MB.");
    let decoded: ImageBitmap;
    try { decoded = await createImageBitmap(blob); } catch { throw new Error("This image could not be decoded. Choose a valid photo."); }
    const { width, height } = decoded; decoded.close();
    if (width < 320 || height < 160 || width * height > 40_000_000) throw new Error("Use a clear image between 320 × 160 and 40 megapixels.");
  }

  async function setImage(blob: Blob) {
    try { await validateImage(blob); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The image is not valid."); return; }
    stopCamera(); clearRecognition(); setPlate(""); setCountry(""); setError(""); setNotice("");
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    const url = URL.createObjectURL(blob); imageUrlRef.current = url; imageBlobRef.current = blob;
    setImageUrl(url);
  }

  async function chooseImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
    if (file) await setImage(file);
  }

  function clearImage() {
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    imageUrlRef.current = null; imageBlobRef.current = null; setImageUrl(null); clearRecognition(); setPlate(""); setCountry(""); setError(""); setNotice("");
  }

  async function recognizePlate() {
    const image = imageBlobRef.current;
    if (!image) { setError("Capture or choose a vehicle image first."); return; }
    setError(""); setNotice(""); clearRecognition(); readPlateMutation.reset();
    try {
      const form = new FormData(); form.set("image", image, "vehicle.jpg");
      const payload = await readPlateMutation.mutateAsync(form);
      const result = payload.result;
      setCandidates(result.candidates); setSource("OCR");
      if (!result.candidates.length) { setNotice("No plate found. Rescan or enter the plate manually."); setSource("MANUAL"); return; }
      setSelectedCandidate(0); setPlate(result.candidates[0]!.plate); setCountry(""); setRegistryLookupRequested(true); setDetailsDialogOpen(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "OCR could not process this image. You can continue manually."); }
  }

  function changePlate(value: string) {
    const normalized = value.toUpperCase();
    setPlate(normalized);
    setCountry(""); setRegistryLookupRequested(false);
    if (source === "OCR" && normalized !== candidates[selectedCandidate]?.plate.toUpperCase()) {
      setSource("MANUAL"); setCandidates([]); setSelectedCandidate(0);
    }
  }
  function selectCandidate(index: number) { setSelectedCandidate(index); setPlate(candidates[index]?.plate ?? ""); setCountry(""); setRegistryLookupRequested(true); setSource("OCR"); }
  function continueToOperation() {
    if (!canContinue) return;
    setDetailsDialogOpen(false);
    setWorkflowMounted(true);
    setDetailsConfirmed(true);
    setWorkflowStep(1);
  }

  useEffect(() => {
    if (detailsConfirmed) operationBlockRef.current?.scrollIntoView({ block: "start" });
  }, [detailsConfirmed]);

  function openManualEntry() {
    setCandidates([]); setSelectedCandidate(0); setSource("MANUAL"); setPlate(""); setCountry(""); setRegistryLookupRequested(false); setError(""); setNotice(""); setDetailsDialogOpen(true);
  }

  const canContinue = /^[A-Za-z0-9\s-]{2,40}$/.test(plate.trim()) && countryOptions.some((item) => item.code === resolvedCountry);
  const cameraLabel = cameraOptions.length > 1;
  useOperatorPageHeading(!embedded ? {
    title: detailsConfirmed ? "Vehicle operation" : "Identify vehicle",
    description: detailsConfirmed ? "Follow the steps to verify this vehicle and assess its crossing." : "Scan the plate or enter it manually.",
  } : null);
  return (
    <OperatorPageContent className={embedded ? "gap-4" : "flex-1"}>
      {!embedded ? <>
        <OperationProgress currentStep={workflowStep} />
      </> : null}

      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      {notice ? <p className="text-sm text-muted-foreground" role="status">{notice}</p> : null}

      {!detailsConfirmed ? <>
      <Frame spacing="sm">
        <FrameHeader>
          <FrameTitle>Plate image</FrameTitle>
          <p className="text-sm text-muted-foreground">Capture a clear plate image. Images are not saved.</p>
        </FrameHeader>
        <FramePanel className="flex flex-col gap-3 bg-muted/50">
          <div className="relative aspect-[4/3] overflow-hidden bg-slate-950 md:aspect-[16/7]">
            <video aria-label="Live camera preview" autoPlay className={`size-full object-cover ${cameraActive ? "block" : "hidden"}`} muted playsInline ref={videoRef} />
            {imageUrl ? <div aria-label="Captured image preview" className="absolute inset-0 size-full bg-contain bg-center bg-no-repeat bg-slate-950" role="img" style={{ backgroundImage: `url("${imageUrl}")` }} /> : null}
            {cameraActive && !imageUrl ? <div aria-hidden="true" className="pointer-events-none absolute inset-x-[8%] top-1/2 h-[24%] -translate-y-1/2 border-2 border-dashed border-white/90"><span className="absolute -top-7 left-0 bg-slate-950/80 px-2 py-1 text-xs font-medium text-white">Align plate here</span></div> : null}
            {!cameraActive && !imageUrl ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-white"><Camera aria-hidden="true" className="size-8 text-white/70" /><p className="text-sm font-medium">Ready to scan</p></div> : null}
            {imageUrl ? <Button aria-label="Remove captured image" className="absolute right-2 top-2 border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15" onClick={clearImage} size="icon-sm" variant="outline"><Trash2 /></Button> : null}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {cameraActive ? <Button disabled={cameraBusy} onClick={() => void captureFrame()} type="button"><Camera data-icon="inline-start" />Capture plate</Button> : imageUrl ? <Button disabled={busy} onClick={() => void recognizePlate()} type="button">{busy ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <ScanLine data-icon="inline-start" />}{busy ? "Reading plate" : "Read plate"}</Button> : <Button disabled={cameraBusy} onClick={() => void startCamera()} type="button">{cameraBusy ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <Camera data-icon="inline-start" />}{cameraBusy ? "Opening camera" : "Open camera"}</Button>}
            {!cameraActive ? <Button aria-label={imageUrl ? "Choose another photo" : "Choose photo"} disabled={cameraBusy || busy} onClick={() => fileInputRef.current?.click()} size="icon" title={imageUrl ? "Choose another photo" : "Choose photo"} type="button" variant="outline"><ImagePlus aria-hidden="true" /></Button> : null}
            <input accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(event) => void chooseImage(event)} ref={fileInputRef} type="file" />
            {cameraLabel ? <Select items={[{ value: "environment", label: "Rear camera" }, { value: "user", label: "Front camera" }, ...cameraOptions.map((item) => ({ value: item.deviceId, label: item.label }))]} onValueChange={(value) => { if (!value) return; setCameraChoice(value); if (cameraActive) void startCamera(value); }} value={cameraChoice === "user" ? "user" : cameraOptions.some((item) => item.deviceId === cameraChoice) ? cameraChoice : "environment"}><SelectTrigger aria-label="Choose camera" className="justify-center gap-0" title="Choose camera"><SwitchCamera aria-hidden="true" /><span className="sr-only"><SelectValue /></span></SelectTrigger><SelectContent><SelectItem value="environment">Rear camera</SelectItem><SelectItem value="user">Front camera</SelectItem>{cameraOptions.map((item) => <SelectItem key={item.deviceId} value={item.deviceId}>{item.label}</SelectItem>)}</SelectContent></Select> : null}
            {torchAvailable && cameraActive ? <Button aria-label={torchOn ? "Turn flashlight off" : "Turn flashlight on"} aria-pressed={torchOn} onClick={() => void toggleTorch()} size="icon" title={torchOn ? "Turn flashlight off" : "Turn flashlight on"} type="button" variant="outline"><Flashlight aria-hidden="true" /></Button> : null}
            {cameraActive ? <Button aria-label="Stop camera" disabled={cameraBusy} onClick={stopCamera} size="icon" title="Stop camera" type="button" variant="ghost"><VideoOff aria-hidden="true" /></Button> : <Button aria-label="Enter plate manually" onClick={openManualEntry} size="icon" title="Enter plate manually" type="button" variant="ghost"><Keyboard aria-hidden="true" /></Button>}
          </div>

          {cameraActive && zoomRange && zoom !== null ? <div className="flex items-center gap-3"><Label htmlFor="camera-zoom">Zoom</Label><input className="w-full accent-ring" id="camera-zoom" max={zoomRange.max} min={zoomRange.min} onChange={(event) => void applyZoom(Number(event.target.value))} step={zoomRange.step} type="range" value={zoom} /><span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{zoom.toFixed(1)}×</span></div> : null}
        </FramePanel>
      </Frame>

      </> : null}

      {candidates.length > 0 && !detailsDialogOpen && !detailsConfirmed ? <Frame spacing="sm"><FrameHeader><FrameTitle>Plate detected</FrameTitle></FrameHeader><FramePanel className="flex flex-wrap items-center justify-between gap-3"><p className="font-mono text-lg font-semibold text-foreground">{plate}</p><Button onClick={() => setDetailsDialogOpen(true)} type="button">Review plate <ArrowRight /></Button></FramePanel></Frame> : null}

      <Dialog onOpenChange={(open) => { setDetailsDialogOpen(open); if (!open && workflowMounted) { setDetailsConfirmed(true); setWorkflowStep(1); } }} open={detailsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{source === "OCR" ? "Check detected plate" : "Enter plate"}</DialogTitle>
            <DialogDescription>Check the plate and issuing country before continuing.</DialogDescription>
          </DialogHeader>
          <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); continueToOperation(); }}>
            {source === "OCR" && candidates.length > 1 ? <div className="flex flex-col gap-2"><p className="text-sm font-medium">Detected plates</p><div className="flex flex-wrap gap-2">{candidates.map((candidate, index) => <Button aria-pressed={selectedCandidate === index} key={`${candidate.plate}-${index}`} onClick={() => selectCandidate(index)} size="sm" type="button" variant={selectedCandidate === index ? "secondary" : "outline"}>{candidate.plate}</Button>)}</div></div> : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="registration-plate">Plate number</Label>
              <Input autoComplete="off" autoFocus className="font-mono text-lg font-semibold uppercase" id="registration-plate" maxLength={40} onBlur={() => setRegistryLookupRequested(true)} onChange={(event) => changePlate(event.target.value)} required value={plate} />
            </div>
            {registryLookupEnabled && registryLookup.isFetching ? <p className="text-sm text-muted-foreground" role="status">Checking the vehicle registry…</p> : null}
            {registryLookupEnabled && registryLookup.isError ? <div className="flex flex-wrap items-center gap-2 text-sm text-destructive" role="alert"><span>Could not check the registry.</span><Button onClick={() => void registryLookup.refetch()} size="sm" type="button" variant="outline">Retry</Button></div> : null}
            {registryLookup.isSuccess && countryMatch ? <div aria-live="polite" className="flex flex-col gap-1"><p className="text-sm font-medium">Registered vehicle found</p><p className="text-sm text-muted-foreground">{countryMatch.category.group.name} · {countryMatch.category.name}</p><div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">{countryMatch.grossWeight ? <span>Gross weight: {countryMatch.grossWeight} t</span> : null}{countryMatch.axleCount ? <span>Axles: {countryMatch.axleCount}</span> : null}{countryMatch.seatingCapacity ? <span>Seats: {countryMatch.seatingCapacity}</span> : null}{countryMatch.vehicleUsage ? <span>Usage: {countryMatch.vehicleUsage}</span> : null}{countryMatch.trailerConfiguration ? <span>Trailer: {countryMatch.trailerConfiguration}</span> : null}</div></div> : null}
            {registryLookup.isSuccess && registryMatches.length > 1 && !country ? <p className="text-sm text-muted-foreground">More than one country record matches. Choose the correct country.</p> : null}
            {registryLookup.isSuccess && registryMatches.length === 0 ? <p className="text-sm text-muted-foreground">No registry match. Choose the country to use if this vehicle needs registration.</p> : null}
            {registryLookup.isSuccess && registryMatches.length > 0 && country && !countryMatch ? <p className="text-sm text-muted-foreground">No vehicle is registered under this country. Check the country or continue to registration.</p> : null}
            <CountrySelect id="registration-country" onValueChange={setCountry} value={resolvedCountry} />
            <DialogFooter>
              <Button onClick={() => setDetailsDialogOpen(false)} type="button" variant="outline">Cancel</Button>
              <Button disabled={!canContinue} type="submit">{countryMatch ? "Continue with vehicle" : "Continue"} <ArrowRight /></Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {workflowMounted ? <section aria-label="Vehicle registry and operation" className="scroll-mt-4" hidden={!detailsConfirmed} ref={operationBlockRef}>
        <NewOperationWorkflow scope={scope} embedded initialPlate={plate} initialCountry={resolvedCountry} initialIdentification={source} initialOcrReceipt={source === "OCR" ? candidates[selectedCandidate]?.receipt ?? "" : ""} initialVehicle={countryMatch ?? undefined} key={`${plate}-${resolvedCountry}-${source}`} onBackToIdentify={() => { setDetailsConfirmed(false); setWorkflowStep(0); setDetailsDialogOpen(true); }} onOperationStarted={() => { setWorkflowStep(3); onOperationStarted?.(); }} onOperationUpdated={onOperationUpdated} onOperationCompleted={onOperationCompleted} onProgressChange={setWorkflowStep} />
      </section> : null}
    </OperatorPageContent>
  );
}
