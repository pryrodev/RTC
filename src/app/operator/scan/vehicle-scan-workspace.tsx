"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { AlertCircle, ArrowRight, Camera, Check, FileText, ImagePlus, LoaderCircle, RefreshCw, ScanLine, ShieldCheck, SwitchCamera, Trash2 } from "lucide-react";
import { inputClass } from "@/app/admin/categories/catalog-ui";

const maxImageBytes = 8 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
type ScanMode = "plate" | "document" | "manual";
type PlateCandidate = { plate: string; confidence?: number; receipt: string; boundingBox: { x: number; y: number; width: number; height: number } };
type CameraOption = { deviceId: string; label: string };
type CameraCapabilities = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number }; torch?: boolean; focusMode?: string[] };

function buildCountryOptions() {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const values: Array<{ code: string; label: string }> = [];
  for (let first = 65; first <= 90; first++) for (let second = 65; second <= 90; second++) {
    const code = String.fromCharCode(first, second);
    const label = names.of(code);
    if (label && label !== code && !label.toLowerCase().includes("unknown region")) values.push({ code, label });
  }
  return values.sort((a, b) => a.label.localeCompare(b.label));
}

export default function VehicleScanWorkspace() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageUrlRef = useRef<string | null>(null);
  const imageBlobRef = useRef<Blob | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const countryOptions = useMemo(buildCountryOptions, []);
  const [mode, setMode] = useState<ScanMode>("plate");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraOptions, setCameraOptions] = useState<CameraOption[]>([]);
  const [cameraChoice, setCameraChoice] = useState("environment");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [plate, setPlate] = useState("");
  const [country, setCountry] = useState("");
  const [countrySearch, setCountrySearch] = useState("");
  const [candidates, setCandidates] = useState<PlateCandidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState(0);
  const [providerModel, setProviderModel] = useState("");
  const [source, setSource] = useState<"OCR" | "MANUAL">("MANUAL");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(null);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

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
    setCandidates([]); setSelectedCandidate(0); setProviderModel(""); setSource("MANUAL"); setConfirmed(false);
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
    stopCamera(); clearRecognition(); setError(""); setNotice("");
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
    imageUrlRef.current = null; imageBlobRef.current = null; setImageUrl(null); clearRecognition(); setError("");
  }

  async function recognizePlate() {
    const image = imageBlobRef.current;
    if (!image) { setError("Capture or choose a vehicle image first."); return; }
    setBusy(true); setError(""); setNotice(""); clearRecognition();
    try {
      const form = new FormData(); form.set("image", image, "vehicle.jpg");
      const response = await fetch("/api/operator/ocr/plate", { method: "POST", body: form, cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "OCR could not process this image.");
      const result = payload.result as { provider: string; model: string; candidates: PlateCandidate[] };
      setCandidates(result.candidates); setProviderModel(result.model); setSource("OCR"); setConfirmed(false);
      if (!result.candidates.length) { setNotice("No plate text was confidently matched from the detected text. Enter the plate manually or rescan a closer, clearer image."); setSource("MANUAL"); return; }
      setSelectedCandidate(0); setPlate(result.candidates[0]!.plate); setNotice("Check the detected plate carefully. OCR results are suggestions and require your confirmation.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "OCR could not process this image. You can continue manually."); }
    finally { setBusy(false); }
  }

  function changePlate(value: string) { setPlate(value.toUpperCase()); setConfirmed(false); }
  function selectCandidate(index: number) { setSelectedCandidate(index); setPlate(candidates[index]?.plate ?? ""); setSource("OCR"); setConfirmed(false); }
  function chooseCountry(value: string) {
    setCountrySearch(value);
    const match = value.match(/^([A-Z]{2})\s+—\s+/i);
    setCountry(match ? match[1]!.toUpperCase() : ""); setConfirmed(false);
  }

  function continueToOperation() {
    if (!confirmed || !canContinue) return;
    const params = new URLSearchParams({ plate: plate.trim().toUpperCase(), country, identification: source.toLowerCase() });
    if (source === "OCR" && candidates[selectedCandidate]?.receipt) params.set("ocrReceipt", candidates[selectedCandidate]!.receipt);
    router.push(`/operator/operations/new?${params.toString()}`);
  }

  const selectedCountryOption = countryOptions.find((item) => item.code === country);
  const canContinue = /^[A-Za-z0-9\s-]{2,40}$/.test(plate.trim()) && Boolean(selectedCountryOption);
  const cameraLabel = cameraOptions.length > 1;

  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#078ece]">Vehicle operations</p><h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Identify a vehicle</h1><p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">Scan a plate, prepare an authorized document for a future workflow, or identify a vehicle manually.</p></div>
      <Link className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50" href="/operator/operations/new">Open vehicle registry <ArrowRight className="size-3.5" /></Link>
    </header>

    <nav aria-label="Identification mode" className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1">
      <button aria-pressed={mode === "plate"} className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold ${mode === "plate" ? "bg-white text-[#078ece] shadow-sm" : "text-slate-600"}`} onClick={() => { setMode("plate"); setError(""); }} type="button"><ScanLine className="size-4" /><span>Plate scan</span></button>
      <button aria-pressed={mode === "document"} className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold ${mode === "document" ? "bg-white text-[#078ece] shadow-sm" : "text-slate-600"}`} onClick={() => { setMode("document"); setError(""); }} type="button"><FileText className="size-4" /><span>Documents</span></button>
      <button aria-pressed={mode === "manual"} className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold ${mode === "manual" ? "bg-white text-[#078ece] shadow-sm" : "text-slate-600"}`} onClick={() => { setMode("manual"); setSource("MANUAL"); setConfirmed(false); setError(""); }} type="button"><Check className="size-4" /><span>Manual</span></button>
    </nav>

    {mode === "document" ? <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6"><div className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-amber-700" /><div><h2 className="text-sm font-semibold text-amber-950">Document scanning is not enabled</h2><p className="mt-1 text-xs leading-5 text-amber-900">The approved document types and exact fields to extract have not been defined for this workflow. Identity-document OCR is intentionally unavailable. Do not upload identity or registration documents here; continue with plate scanning or manual identification.</p><Link className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900" href="/operator/scan" onClick={() => setMode("plate")}>Return to plate scan</Link></div></div></section> : null}

    {mode !== "document" ? <>
      {error ? <div className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="alert"><AlertCircle className="size-4 shrink-0" />{error}</div> : null}
      {notice ? <div className="flex gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs leading-5 text-sky-900" role="status"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#078ece]" />{notice}</div> : null}

      {mode === "plate" ? <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="camera-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-5"><div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-xl bg-sky-50 text-[#078ece]"><ScanLine className="size-4.5" /></span><div><h2 className="text-sm font-semibold text-slate-900" id="camera-heading">Plate camera</h2><p className="mt-0.5 text-[10px] text-slate-500">Align the plate in the guide; capture a close, readable image</p></div></div>{cameraActive ? <button className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50" onClick={stopCamera} type="button">Stop camera</button> : null}</div>
          <div className="relative aspect-[4/3] overflow-hidden bg-slate-950 sm:aspect-video"><video aria-label="Live camera preview" autoPlay className={`size-full object-cover ${cameraActive ? "block" : "hidden"}`} muted playsInline ref={videoRef} />{imageUrl ? <div aria-label="Captured image preview" className="absolute inset-0 size-full bg-contain bg-center bg-no-repeat bg-slate-950" role="img" style={{ backgroundImage: `url("${imageUrl}")` }} /> : null}{cameraActive && !imageUrl ? <div aria-hidden="true" className="pointer-events-none absolute inset-x-[8%] top-1/2 h-[24%] -translate-y-1/2 rounded-xl border-2 border-dashed border-white/90 shadow-[0_0_0_999px_rgba(15,23,42,0.28)]"><span className="absolute -top-7 left-0 rounded bg-slate-950/60 px-2 py-1 text-[10px] font-medium text-white">Align plate inside</span></div> : null}{!cameraActive && !imageUrl ? <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-white"><Camera className="size-10 text-white/70" /><p className="mt-3 text-sm font-semibold">Plate camera</p><p className="mt-1 max-w-sm text-xs leading-5 text-white/65">Use the rear camera and bring the registration plate into focus.</p></div> : null}{imageUrl ? <button aria-label="Remove captured image" className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-lg bg-slate-950/70 text-white hover:bg-slate-950" onClick={clearImage} type="button"><Trash2 className="size-4" /></button> : null}</div>
          <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">{cameraActive ? <button className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#078ece] px-3 text-xs font-semibold text-white hover:bg-[#067fb9]" onClick={() => void captureFrame()} type="button"><Camera className="size-3.5" />Capture</button> : <button className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#078ece] px-3 text-xs font-semibold text-white hover:bg-[#067fb9] disabled:opacity-60" disabled={cameraBusy || Boolean(imageUrl)} onClick={() => void startCamera()} type="button">{cameraBusy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}{cameraBusy ? "Opening camera…" : "Open camera"}</button>}
            <button className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50" onClick={() => fileInputRef.current?.click()} type="button"><ImagePlus className="size-3.5" />{imageUrl ? "Retake / choose another" : "Choose photo"}</button><input accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(event) => void chooseImage(event)} ref={fileInputRef} type="file" />
            {cameraLabel ? <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-2 text-[10px] text-slate-600"><SwitchCamera className="size-3.5" /><span className="sr-only">Select camera</span><select aria-label="Select camera" className="max-w-40 bg-transparent text-xs" onChange={(event) => { setCameraChoice(event.target.value); if (cameraActive) void startCamera(event.target.value); }} value={cameraChoice === "user" ? "user" : cameraOptions.some((item) => item.deviceId === cameraChoice) ? cameraChoice : "environment"}><option value="environment">Rear camera</option><option value="user">Front camera</option>{cameraOptions.map((item) => <option key={item.deviceId} value={item.deviceId}>{item.label}</option>)}</select></label> : <button className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600" onClick={() => { const next = cameraChoice === "environment" ? "user" : "environment"; setCameraChoice(next); if (cameraActive) void startCamera(next); }} type="button"><SwitchCamera className="size-3.5" />{cameraChoice === "environment" ? "Use front" : "Use rear"}</button>}
            {torchAvailable && cameraActive ? <button aria-pressed={torchOn} className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600" onClick={() => void toggleTorch()} type="button">{torchOn ? "Flashlight on" : "Flashlight"}</button> : null}</div>
          {cameraActive && zoomRange && zoom !== null ? <div className="flex items-center gap-3 px-5 pb-4"><label className="text-[10px] font-medium text-slate-500" htmlFor="camera-zoom">Zoom</label><input className="w-full accent-[#078ece]" id="camera-zoom" max={zoomRange.max} min={zoomRange.min} onChange={(event) => void applyZoom(Number(event.target.value))} step={zoomRange.step} type="range" value={zoom} /><span className="w-10 text-right text-[10px] tabular-nums text-slate-500">{zoom.toFixed(1)}×</span></div> : null}
        </section>

        <IdentificationForm plate={plate} changePlate={changePlate} country={country} countrySearch={countrySearch} chooseCountry={chooseCountry} countryOptions={countryOptions} candidates={candidates} selectedCandidate={selectedCandidate} selectCandidate={selectCandidate} providerModel={providerModel} source={source} busy={busy} imageUrl={imageUrl} confirmed={confirmed} setConfirmed={setConfirmed} canContinue={canContinue} continueToOperation={continueToOperation} recognize={recognizePlate} rescan={() => { clearImage(); setNotice(""); }} />
      </div> : <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="manual-identification-heading"><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#078ece]">Manual fallback</p><h2 className="mt-1 text-base font-semibold text-slate-900" id="manual-identification-heading">Identify the vehicle manually</h2><p className="mt-1 text-xs leading-5 text-slate-500">Enter the registration number you see on the vehicle, then select the issuing country. The registry lookup is the next step.</p><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="block text-xs font-medium text-slate-700">Registration number<input autoComplete="off" className={`${inputClass} mt-1.5 uppercase`} maxLength={40} onChange={(event) => { changePlate(event.target.value); setSource("MANUAL"); }} placeholder="Enter plate as displayed" value={plate} /></label><CountryField value={countrySearch} options={countryOptions} onChange={chooseCountry} /></div><ConfirmationActions confirmed={confirmed} setConfirmed={setConfirmed} canContinue={canContinue} continueToOperation={continueToOperation} source={source} model={providerModel} /></section>}
      <p className="text-[10px] leading-4 text-slate-400">Plate recognition is a suggestion only. The operator confirms plate and country; the server performs registry lookup and category selection. OCR does not set movement, tax, payment or clearance.</p>
    </> : null}
  </div>;
}

function CountryField({ value, options, onChange }: { value: string; options: Array<{ code: string; label: string }>; onChange: (value: string) => void }) {
  return <label className="block text-xs font-medium text-slate-700">Issuing country<SearchableCountryList options={options} /><input autoComplete="off" className={`${inputClass} mt-1.5`} list="rtc-issuing-countries" onChange={(event) => onChange(event.target.value)} placeholder="Search country or code" value={value} /><span className="mt-1 block text-[10px] text-slate-400">Choose a country from the suggestions.</span></label>;
}

function SearchableCountryList({ options }: { options: Array<{ code: string; label: string }> }) {
  return <datalist id="rtc-issuing-countries">{options.map((item) => <option key={item.code} value={`${item.code} — ${item.label}`} />)}</datalist>;
}

function IdentificationForm(props: { plate: string; changePlate: (value: string) => void; country: string; countrySearch: string; chooseCountry: (value: string) => void; countryOptions: Array<{ code: string; label: string }>; candidates: PlateCandidate[]; selectedCandidate: number; selectCandidate: (index: number) => void; providerModel: string; source: "OCR" | "MANUAL"; busy: boolean; imageUrl: string | null; confirmed: boolean; setConfirmed: (value: boolean) => void; canContinue: boolean; continueToOperation: () => void; recognize: () => void; rescan: () => void }) {
  const selected = props.candidates[props.selectedCandidate];
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="vehicle-details-heading"><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#078ece]">Plate recognition</p><h2 className="mt-1 text-base font-semibold text-slate-900" id="vehicle-details-heading">Review vehicle details</h2><p className="mt-1 text-xs leading-5 text-slate-500">Captured images are processed for this request and are not saved. Country is never inferred from plate format.</p>
    <button className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#078ece]/30 bg-sky-50 px-3 text-xs font-semibold text-[#0675a8] disabled:opacity-60" disabled={!props.imageUrl || props.busy} onClick={props.recognize} type="button">{props.busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <ScanLine className="size-3.5" />}{props.busy ? "Reading plate…" : props.candidates.length ? "Rescan plate" : "Read plate with OCR"}</button>
    {props.candidates.length ? <div className="mt-4 space-y-2"><p className="text-[10px] font-semibold text-slate-600">Detected plate suggestions</p>{props.candidates.map((item, index) => <button aria-pressed={props.selectedCandidate === index} className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${props.selectedCandidate === index ? "border-[#078ece] bg-sky-50" : "border-slate-200"}`} key={`${item.plate}-${index}`} onClick={() => props.selectCandidate(index)} type="button"><span className="font-semibold tracking-wide">{item.plate}</span><span className="text-[10px] text-slate-500">{item.confidence === undefined ? "Confidence unavailable" : `${(item.confidence * 100).toFixed(1)}% text confidence`}</span></button>)}</div> : null}
    {props.source === "OCR" && selected ? <p className="mt-2 text-[10px] text-slate-400">Provider: NVIDIA NIM · {props.providerModel}</p> : null}
    <div className="mt-4 space-y-3"><label className="block text-xs font-medium text-slate-700">Registration number<input autoComplete="off" className={`${inputClass} mt-1.5 uppercase`} maxLength={40} onChange={(event) => props.changePlate(event.target.value)} placeholder="Detected plate or enter manually" value={props.plate} /></label><CountryField options={props.countryOptions} onChange={props.chooseCountry} value={props.countrySearch} /></div>
    <ConfirmationActions confirmed={props.confirmed} setConfirmed={props.setConfirmed} canContinue={props.canContinue} continueToOperation={props.continueToOperation} source={props.source} model={props.providerModel} />
    {props.imageUrl ? <button className="mt-3 inline-flex h-8 items-center gap-2 text-[10px] font-semibold text-slate-500 hover:text-slate-800" onClick={props.rescan} type="button"><RefreshCw className="size-3" />Retake or replace image</button> : null}
  </section>;
}

function ConfirmationActions({ confirmed, setConfirmed, canContinue, continueToOperation, source, model }: { confirmed: boolean; setConfirmed: (value: boolean) => void; canContinue: boolean; continueToOperation: () => void; source: "OCR" | "MANUAL"; model: string }) {
  return <div className="mt-5 space-y-3 border-t border-slate-100 pt-4"><label className="flex items-start gap-2 text-[11px] leading-5 text-slate-600"><input checked={confirmed} className="mt-1 accent-[#078ece]" onChange={(event) => setConfirmed(event.target.checked)} type="checkbox" /><span>I checked the plate and selected the issuing country. {source === "OCR" ? <span className="text-slate-400">OCR suggestion: {model}</span> : "Identification entered manually."}</span></label><button className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white hover:bg-[#067fb9] disabled:cursor-not-allowed disabled:opacity-50" disabled={!canContinue || !confirmed} onClick={continueToOperation} type="button">Confirm and look up vehicle <ArrowRight className="size-3.5" /></button><p className="text-[10px] leading-4 text-slate-400">The next step searches the registry and lets you select an existing vehicle or register a missing one. No vehicle details are invented.</p></div>;
}
