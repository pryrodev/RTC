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
import { detectPlateRegions, type PlateRegion } from "@/features/operator/ocr/api/detect-plate-regions";

const maxImageBytes = 8 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
type CameraOption = { deviceId: string; label: string };
type CameraCapabilities = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number }; torch?: boolean; focusMode?: string[] };
export default function VehicleScanWorkspace({ scope, embedded = false, onOperationStarted, onOperationUpdated, onOperationCompleted, currentStep, onWorkflowStepChange }: { scope: { userId: string; borderPostId: string }; embedded?: boolean; onOperationStarted?: () => void; onOperationUpdated?: () => void; onOperationCompleted?: () => void; currentStep?: number; onWorkflowStepChange?: (step: number) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraFrameRef = useRef<HTMLDivElement>(null);
  const operationBlockRef = useRef<HTMLElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageUrlRef = useRef<string | null>(null);
  const imageBlobRef = useRef<Blob | null>(null);
  const sourceImageIsPlateCropRef = useRef(false);
  const cropPreviewRequestRef = useRef(0);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [detailsConfirmed, setDetailsConfirmed] = useState(false);
  const [workflowMounted, setWorkflowMounted] = useState(false);
  const [standaloneStep, setStandaloneStep] = useState(0);
  const [workflowDirection, setWorkflowDirection] = useState<"ENTRY" | "EXIT">("ENTRY");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFrameSize, setCameraFrameSize] = useState({ width: 0, height: 0 });
  const [cameraVideoSize, setCameraVideoSize] = useState({ width: 0, height: 0 });
  const [liveRegions, setLiveRegions] = useState<PlateRegion[]>([]);
  const [liveDetectionAvailable, setLiveDetectionAvailable] = useState<boolean | null>(null);
  const [selectedLiveRegion, setSelectedLiveRegion] = useState(0);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraOptions, setCameraOptions] = useState<CameraOption[]>([]);
  const [cameraChoice, setCameraChoice] = useState("environment");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageIsPlateCrop, setImageIsPlateCrop] = useState(false);
  const [plate, setPlate] = useState("");
  const [debouncedPlate, setDebouncedPlate] = useState("");
  const [country, setCountry] = useState("");
  const [registryLookupRequested, setRegistryLookupRequested] = useState(false);
  const [candidates, setCandidates] = useState<PlateCandidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState(0);
  const [source, setSource] = useState<"OCR" | "MANUAL">("MANUAL");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const readPlateMutation = useReadPlate();
  const busy = readPlateMutation.isPending;
  useEffect(() => {
    const delay = source === "OCR" || !detailsDialogOpen ? 0 : 300;
    const nextPlate = detailsDialogOpen || source === "OCR" ? plate : "";
    const timeout = window.setTimeout(() => setDebouncedPlate(nextPlate), delay);
    return () => window.clearTimeout(timeout);
  }, [detailsDialogOpen, plate, source]);
  const lookupPlate = source === "OCR" ? plate : debouncedPlate;
  const validLookupPlate = /^[A-Za-z0-9\s-]{2,40}$/.test(lookupPlate.trim());
  const validCurrentPlate = /^[A-Za-z0-9\s-]{2,40}$/.test(plate.trim());
  const plateLookupWaiting = source === "MANUAL" && detailsDialogOpen && validCurrentPlate && lookupPlate !== plate;
  const registryLookupEnabled = validLookupPlate && (source === "OCR" ? registryLookupRequested : detailsDialogOpen && lookupPlate === plate);
  const registryLookup = useOperatorVehicles(scope, { search: lookupPlate, exact: true }, { enabled: registryLookupEnabled });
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
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false); setLiveRegions([]); setLiveDetectionAvailable(null); setSelectedLiveRegion(0); setZoom(null); setZoomRange(null); setTorchAvailable(false); setTorchOn(false);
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
      setLiveRegions([]); setLiveDetectionAvailable(null); setSelectedLiveRegion(0);
      await navigator.mediaDevices.enumerateDevices().then((devices) => setCameraOptions(devices.filter((device) => device.kind === "videoinput").map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Camera ${index + 1}` }))));
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (streamRef.current === stream) streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      if (mountedRef.current) setError("Camera permission or initialization failed. Check browser permission, then choose a photo or identify the vehicle manually.");
    } finally { if (mountedRef.current) setCameraBusy(false); }
  }

  useEffect(() => {
    if (!cameraActive || imageUrl) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;
    const detectNextFrame = async () => {
      const video = videoRef.current;
      if (stopped || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth < 320 || video.videoHeight < 160) {
        if (!stopped) timer = setTimeout(() => void detectNextFrame(), 250);
        return;
      }
      const scale = Math.min(1, 640 / video.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(320, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(160, Math.round(video.videoHeight * (canvas.width / video.videoWidth)));
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) return;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.58));
      if (!frame || stopped) return;
      const form = new FormData();
      form.set("image", frame, "preview.jpg");
      controller = new AbortController();
      previewAbortRef.current = controller;
      try {
        const result = await detectPlateRegions(form, controller.signal);
        if (stopped) return;
        setLiveDetectionAvailable(result.available);
        const sortedRegions = [...result.regions].sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
        setLiveRegions(sortedRegions);
        setSelectedLiveRegion(0);
        if (!result.available) return;
      } catch (cause) {
        if (stopped || controller.signal.aborted) return;
        setLiveDetectionAvailable(false);
        setLiveRegions([]);
        if (cause instanceof Error && "status" in cause && cause.status === 429) return;
        return;
      } finally {
        if (previewAbortRef.current === controller) previewAbortRef.current = null;
      }
      if (!stopped) timer = setTimeout(() => void detectNextFrame(), 350);
    };
    void detectNextFrame();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      controller?.abort();
      if (previewAbortRef.current === controller) previewAbortRef.current = null;
    };
  }, [cameraActive, imageUrl]);

  useEffect(() => {
    if (!cameraActive) return;
    const frame = cameraFrameRef.current;
    const video = videoRef.current;
    if (!frame || !video) return;
    const updateSizes = () => {
      setCameraFrameSize({ width: frame.clientWidth, height: frame.clientHeight });
      setCameraVideoSize({ width: video.videoWidth, height: video.videoHeight });
    };
    const observer = new ResizeObserver(updateSizes);
    observer.observe(frame);
    video.addEventListener("loadedmetadata", updateSizes);
    const frameId = requestAnimationFrame(updateSizes);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameId);
      video.removeEventListener("loadedmetadata", updateSizes);
    };
  }, [cameraActive]);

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
    const region = liveRegions[selectedLiveRegion]?.boundingBox;
    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    const boxX = region ? region.x * sourceWidth : 0;
    const boxY = region ? region.y * sourceHeight : 0;
    const boxWidth = region ? region.width * sourceWidth : sourceWidth;
    const boxHeight = region ? region.height * sourceHeight : sourceHeight;
    const paddingX = region ? Math.max(8, boxWidth * 0.14) : 0;
    const paddingY = region ? Math.max(8, boxHeight * 0.28) : 0;
    const left = Math.max(0, Math.floor(boxX - paddingX));
    const top = Math.max(0, Math.floor(boxY - paddingY));
    const right = Math.min(sourceWidth, Math.ceil(boxX + boxWidth + paddingX));
    const bottom = Math.min(sourceHeight, Math.ceil(boxY + boxHeight + paddingY));
    const cropWidth = right - left;
    const cropHeight = bottom - top;
    const scale = region ? Math.min(3, Math.max(1, 320 / cropWidth, 160 / cropHeight)) : 1;
    const canvas = document.createElement("canvas"); canvas.width = Math.round(cropWidth * scale); canvas.height = Math.round(cropHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) { setError("Could not capture this frame. Choose a photo or use manual identification."); return; }
    context.drawImage(video, left, top, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) { setError("Could not capture this frame. Choose a photo or use manual identification."); return; }
    stopCamera();
    await setImage(blob, Boolean(region));
  }

  async function validateImage(blob: Blob) {
    if (!allowedImageTypes.has(blob.type)) throw new Error("Choose a JPEG, PNG or WebP image.");
    if (!blob.size || blob.size > maxImageBytes) throw new Error("Choose an image smaller than 8 MB.");
    let decoded: ImageBitmap;
    try { decoded = await createImageBitmap(blob); } catch { throw new Error("This image could not be decoded. Choose a valid photo."); }
    const { width, height } = decoded; decoded.close();
    if (width < 320 || height < 160 || width * height > 40_000_000) throw new Error("Use a clear image between 320 × 160 and 40 megapixels.");
  }

  async function setImage(blob: Blob, isPlateCrop = false) {
    try { await validateImage(blob); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The image is not valid."); return; }
    stopCamera(); clearRecognition(); setPlate(""); setCountry(""); setError(""); setNotice("");
    cropPreviewRequestRef.current += 1;
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    const url = URL.createObjectURL(blob); imageUrlRef.current = url; imageBlobRef.current = blob;
    sourceImageIsPlateCropRef.current = isPlateCrop;
    setImageUrl(url); setImageIsPlateCrop(isPlateCrop);
  }

  async function showPlateCrop(boundingBox: PlateCandidate["boundingBox"]) {
    const sourceImage = imageBlobRef.current;
    if (!sourceImage) return;
    const requestId = ++cropPreviewRequestRef.current;
    let bitmap: ImageBitmap;
    try { bitmap = await createImageBitmap(sourceImage); } catch { return; }
    const imageWidth = bitmap.width;
    const imageHeight = bitmap.height;
    const normalizedX = Math.max(0, Math.min(1, boundingBox.x));
    const normalizedY = Math.max(0, Math.min(1, boundingBox.y));
    const boxX = normalizedX * imageWidth;
    const boxY = normalizedY * imageHeight;
    const boxWidth = Math.max(0, Math.min(1 - normalizedX, boundingBox.width)) * imageWidth;
    const boxHeight = Math.max(0, Math.min(1 - normalizedY, boundingBox.height)) * imageHeight;
    if (boxWidth < 8 || boxHeight < 8) { bitmap.close(); return; }

    const paddingX = Math.max(6, boxWidth * 0.14);
    const paddingY = Math.max(6, boxHeight * 0.28);
    const left = Math.max(0, Math.floor(boxX - paddingX));
    const top = Math.max(0, Math.floor(boxY - paddingY));
    const right = Math.min(imageWidth, Math.ceil(boxX + boxWidth + paddingX));
    const bottom = Math.min(imageHeight, Math.ceil(boxY + boxHeight + paddingY));
    const width = right - left;
    const height = bottom - top;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) { bitmap.close(); return; }
    context.drawImage(bitmap, left, top, width, height, 0, 0, width, height);
    bitmap.close();
    const crop = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!crop || requestId !== cropPreviewRequestRef.current || !mountedRef.current) return;
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    const cropUrl = URL.createObjectURL(crop);
    imageUrlRef.current = cropUrl;
    setImageUrl(cropUrl);
    setImageIsPlateCrop(true);
  }

  function restoreSourceImagePreview() {
    const sourceImage = imageBlobRef.current;
    if (!sourceImage) return;
    cropPreviewRequestRef.current += 1;
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    const url = URL.createObjectURL(sourceImage);
    imageUrlRef.current = url;
    setImageUrl(url);
    setImageIsPlateCrop(false);
  }

  async function chooseImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
    if (file) await setImage(file);
  }

  function clearImage() {
    cropPreviewRequestRef.current += 1;
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    imageUrlRef.current = null; imageBlobRef.current = null; sourceImageIsPlateCropRef.current = false; setImageUrl(null); setImageIsPlateCrop(false); clearRecognition(); setPlate(""); setCountry(""); setError(""); setNotice("");
  }

  async function recognizePlate() {
    const image = imageBlobRef.current;
    if (!image) { setError("Capture or choose a vehicle image first."); return; }
    const sourceIsAlreadyCrop = sourceImageIsPlateCropRef.current;
    if (imageIsPlateCrop && !sourceIsAlreadyCrop) restoreSourceImagePreview();
    setError(""); setNotice(""); clearRecognition(); readPlateMutation.reset();
    try {
      const form = new FormData(); form.set("image", image, "vehicle.jpg");
      form.set("plateCrop", String(sourceImageIsPlateCropRef.current));
      const payload = await readPlateMutation.mutateAsync(form);
      const result = payload.result;
      setCandidates(result.candidates); setSource("OCR");
      if (!result.candidates.length) { setNotice("No plate found. Rescan or enter the plate manually."); setSource("MANUAL"); return; }
      if (!sourceIsAlreadyCrop) await showPlateCrop(result.candidates[0]!.boundingBox);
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
  function selectCandidate(index: number) {
    const candidate = candidates[index];
    if (!candidate) return;
    setSelectedCandidate(index); setPlate(candidate.plate); setCountry(""); setRegistryLookupRequested(true); setSource("OCR");
    void showPlateCrop(candidate.boundingBox);
  }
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
  function getLiveRegionStyle(region: PlateRegion["boundingBox"]) {
    const { width: frameWidth, height: frameHeight } = cameraFrameSize;
    const { width: videoWidth, height: videoHeight } = cameraVideoSize;
    if (!frameWidth || !frameHeight || !videoWidth || !videoHeight) return undefined;
    const scale = Math.max(frameWidth / videoWidth, frameHeight / videoHeight);
    const renderedWidth = videoWidth * scale;
    const renderedHeight = videoHeight * scale;
    const offsetX = (frameWidth - renderedWidth) / 2;
    const offsetY = (frameHeight - renderedHeight) / 2;
    return {
      left: `${offsetX + region.x * renderedWidth}px`,
      top: `${offsetY + region.y * renderedHeight}px`,
      width: `${region.width * renderedWidth}px`,
      height: `${region.height * renderedHeight}px`,
    };
  }
  const cameraLabel = cameraOptions.length > 1;
  useOperatorPageHeading(!embedded ? {
    title: detailsConfirmed ? "Vehicle operation" : "Identify vehicle",
    description: detailsConfirmed ? "Match the vehicle and record its entry or exit." : "Scan the plate or enter it manually.",
  } : null);
  return (
    <OperatorPageContent className={embedded ? "gap-4" : "flex-1"}>
      {!embedded ? <>
        <OperationProgress currentStep={workflowStep} movementDirection={workflowDirection} />
      </> : null}

      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      {notice ? <p className="text-sm text-muted-foreground" role="status">{notice}</p> : null}

      {!detailsConfirmed ? <>
      <Frame spacing="sm">
        <FrameHeader>
          <FrameTitle>Plate image</FrameTitle>
          <p className="text-sm text-muted-foreground">Aim at the plate. Its shape is detected automatically; images are not saved.</p>
        </FrameHeader>
        <FramePanel className="flex flex-col gap-3 bg-muted/50">
          <div className="relative aspect-[4/3] overflow-hidden bg-slate-950 md:aspect-[16/7]" ref={cameraFrameRef}>
            <video aria-label="Live camera preview" autoPlay className={`size-full object-cover ${cameraActive ? "block" : "hidden"}`} muted playsInline ref={videoRef} />
            {imageUrl ? <div aria-label={imageIsPlateCrop ? "Detected plate crop preview" : "Captured image preview"} className="absolute inset-0 size-full bg-contain bg-center bg-no-repeat bg-slate-950" role="img" style={{ backgroundImage: `url("${imageUrl}")` }} /> : null}
            {imageIsPlateCrop ? <span className="absolute left-2 top-2 rounded-md border border-white/20 bg-slate-950/80 px-2 py-1 text-xs font-medium text-white">Detected plate crop</span> : null}
            {cameraActive && !imageUrl ? <>
              {liveRegions.map((region, index) => <button
                aria-label={`Select detected plate ${index + 1}`}
                aria-pressed={selectedLiveRegion === index}
                className={`absolute z-10 rounded-sm border-2 transition-[border-color,background-color] ${selectedLiveRegion === index ? "border-emerald-400 bg-emerald-400/10" : "border-white/80 bg-white/5"}`}
                key={`${region.boundingBox.x}-${region.boundingBox.y}-${index}`}
                onClick={() => setSelectedLiveRegion(index)}
                style={getLiveRegionStyle(region.boundingBox)}
                type="button"
              ><span className="absolute -top-6 left-0 whitespace-nowrap rounded-sm bg-emerald-600 px-1.5 py-0.5 text-[11px] font-medium text-white">Plate detected</span></button>)}
              <div aria-live="polite" className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-white">
                {liveRegions.length ? "Plate detected · ready to capture" : liveDetectionAvailable === false ? "Live detection unavailable · capture a frame to continue" : liveDetectionAvailable ? "Move the plate into view" : "Finding plate…"}
              </div>
            </> : null}
            {!cameraActive && !imageUrl ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-white"><Camera aria-hidden="true" className="size-8 text-white/70" /><p className="text-sm font-medium">Ready to scan</p></div> : null}
            {imageUrl ? <Button aria-label="Remove captured image" className="absolute right-2 top-2 border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15" onClick={clearImage} size="icon-sm" variant="outline"><Trash2 /></Button> : null}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {cameraActive ? <Button disabled={cameraBusy} onClick={() => void captureFrame()} type="button"><Camera data-icon="inline-start" />{liveRegions.length ? "Capture plate" : "Capture frame"}</Button> : imageUrl ? <Button disabled={busy} onClick={() => void recognizePlate()} type="button">{busy ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <ScanLine data-icon="inline-start" />}{busy ? "Reading plate" : "Read plate"}</Button> : <Button disabled={cameraBusy} onClick={() => void startCamera()} type="button">{cameraBusy ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : <Camera data-icon="inline-start" />}{cameraBusy ? "Opening camera" : "Open camera"}</Button>}
            {!cameraActive ? <Button aria-label={imageUrl ? "Choose another photo" : "Choose photo"} disabled={cameraBusy || busy} onClick={() => fileInputRef.current?.click()} size="icon" title={imageUrl ? "Choose another photo" : "Choose photo"} type="button" variant="outline"><ImagePlus aria-hidden="true" /></Button> : null}
            <input accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => void chooseImage(event)} ref={fileInputRef} type="file" />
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
            {source === "OCR" && imageIsPlateCrop && imageUrl ? <div aria-label="Detected plate crop" className="h-24 w-full rounded-lg border border-border bg-slate-950 bg-contain bg-center bg-no-repeat" role="img" style={{ backgroundImage: `url("${imageUrl}")` }} /> : null}
            {source === "OCR" && candidates.length > 1 ? <div className="flex flex-col gap-2"><p className="text-sm font-medium">Detected plates</p><div className="flex flex-wrap gap-2">{candidates.map((candidate, index) => <Button aria-pressed={selectedCandidate === index} key={`${candidate.plate}-${index}`} onClick={() => selectCandidate(index)} size="sm" type="button" variant={selectedCandidate === index ? "secondary" : "outline"}>{candidate.plate}</Button>)}</div></div> : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="registration-plate">Plate number</Label>
              <Input autoComplete="off" autoFocus className="font-mono text-lg font-semibold uppercase" id="registration-plate" maxLength={40} onChange={(event) => changePlate(event.target.value)} required value={plate} />
            </div>
            {plateLookupWaiting || (registryLookupEnabled && registryLookup.isFetching) ? <p className="text-sm text-muted-foreground" role="status">Checking the vehicle registry…</p> : null}
            {registryLookupEnabled && registryLookup.isError ? <div className="flex flex-wrap items-center gap-2 text-sm text-destructive" role="alert"><span>Could not check the registry.</span><Button onClick={() => void registryLookup.refetch()} size="sm" type="button" variant="outline">Retry</Button></div> : null}
            {registryLookupEnabled && registryLookup.isSuccess && countryMatch ? <div aria-live="polite" className="flex flex-col gap-1"><p className="text-sm font-medium">Registered vehicle found</p><p className="text-sm text-muted-foreground">{countryMatch.category.group.name} · {countryMatch.category.name}</p><div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">{countryMatch.grossWeight ? <span>Gross weight: {countryMatch.grossWeight} t</span> : null}{countryMatch.axleCount ? <span>Axles: {countryMatch.axleCount}</span> : null}{countryMatch.seatingCapacity ? <span>Seats: {countryMatch.seatingCapacity}</span> : null}{countryMatch.vehicleUsage ? <span>Usage: {countryMatch.vehicleUsage}</span> : null}{countryMatch.trailerConfiguration ? <span>Trailer: {countryMatch.trailerConfiguration}</span> : null}</div></div> : null}
            {registryLookupEnabled && registryLookup.isSuccess && registryMatches.length > 1 && !country ? <p className="text-sm text-muted-foreground">More than one country record matches. Choose the correct country.</p> : null}
            {registryLookupEnabled && registryLookup.isSuccess && registryMatches.length === 0 ? <p className="text-sm text-muted-foreground">No registry match. Choose the country to use if this vehicle needs registration.</p> : null}
            {registryLookupEnabled && registryLookup.isSuccess && registryMatches.length > 0 && country && !countryMatch ? <p className="text-sm text-muted-foreground">No vehicle is registered under this country. Check the country or continue to registration.</p> : null}
            <CountrySelect id="registration-country" onValueChange={setCountry} value={resolvedCountry} />
            <DialogFooter>
              <Button onClick={() => setDetailsDialogOpen(false)} type="button" variant="outline">Cancel</Button>
              <Button disabled={!canContinue} type="submit">{countryMatch ? "Continue with vehicle" : "Continue"} <ArrowRight /></Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {workflowMounted ? <section aria-label="Vehicle registry and operation" className="scroll-mt-4" hidden={!detailsConfirmed} ref={operationBlockRef}>
        <NewOperationWorkflow scope={scope} embedded initialPlate={plate} initialCountry={resolvedCountry} initialIdentification={source} initialOcrReceipt={source === "OCR" ? candidates[selectedCandidate]?.receipt ?? "" : ""} initialVehicle={countryMatch ?? undefined} key={`${plate}-${resolvedCountry}-${source}`} onBackToIdentify={() => { setDetailsConfirmed(false); setWorkflowStep(0); setWorkflowDirection("ENTRY"); setDetailsDialogOpen(true); }} onOperationStarted={() => { setWorkflowStep(3); onOperationStarted?.(); }} onOperationUpdated={onOperationUpdated} onOperationCompleted={onOperationCompleted} onProgressChange={(step, direction) => { setWorkflowStep(step); if (direction) setWorkflowDirection(direction); }} />
      </section> : null}
    </OperatorPageContent>
  );
}
