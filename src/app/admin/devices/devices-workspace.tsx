"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, CirclePlus, Copy, KeyRound, MapPinned, Search, ShieldCheck, ShieldX, Smartphone, X, type LucideIcon } from "lucide-react";
import BorderPostsManager, { type BorderPostPageData } from "../borders/border-posts-manager";
import { notifyInfo, notifySuccess, notifyWarning } from "@/lib/notifications";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";

type BorderChoice = { id: string; code: string; name: string };
type DeviceStatusValue = "ENROLLED" | "APPROVED" | "REVOKED";
type DeviceRecord = {
  id: string;
  label: string;
  serialNumber: string | null;
  manufacturer: string | null;
  model: string | null;
  status: DeviceStatusValue;
  createdAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
  borderPost: (BorderChoice & { active: boolean }) | null;
};
type DevicePageData = {
  items: DeviceRecord[];
  borderPosts: BorderChoice[];
  summary: { enrolled: number; approved: number; revoked: number };
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};
type DevicesWorkspaceProps = { initialDevices: DevicePageData; initialBorders: BorderPostPageData; initialSearch?: string };
type Tab = "devices" | "borders";
type IssuedCode = { value: string; title: string; description: string };
type RevokeTarget = Pick<DeviceRecord, "id" | "label" | "borderPost">;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function DevicesWorkspace({ initialDevices, initialBorders, initialSearch = "" }: DevicesWorkspaceProps) {
  const [tab, setTab] = useState<Tab>(initialSearch ? "devices" : "borders");
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState<"all" | "enrolled" | "approved" | "revoked">("all");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [assignmentTarget, setAssignmentTarget] = useState<{ device: DeviceRecord; borderPostId: string } | null>(null);
  const [issuedCode, setIssuedCode] = useState<IssuedCode | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<RevokeTarget | null>(null);
  const [reissueTarget, setReissueTarget] = useState<RevokeTarget | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const params = useMemo(() => new URLSearchParams({ search, status, page: String(page) }), [page, search, status]);
  const deviceQuery = useAdminResourceQuery<DevicePageData>({
    resource: "devices",
    url: `/api/admin/devices?${params}`,
    filters: { search, status, page },
    initialData: search === initialSearch && status === "all" && page === 1 ? initialDevices : undefined,
  });
  const data = deviceQuery.data ?? initialDevices;
  const savingMutation = useAdminResourceMutation("devices");
  const saving = savingMutation.isPending;
  const loading = deviceQuery.isFetching;

  function openCreate() {
    setLabel("");
    setSerialNumber("");
    setManufacturer("");
    setModel("");
    setError(null);
    setCreateOpen(true);
  }

  async function createDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const payload = await savingMutation.mutateAsync({ url: "/api/admin/devices", method: "POST", body: {
          label,
          serialNumber,
          ...(manufacturer.trim() ? { manufacturer } : {}),
          ...(model.trim() ? { model } : {}),
      } });
      const enrollment = payload as { activationCode?: string; device?: { label: string; serialNumber: string } };
      if (!enrollment.activationCode || !enrollment.device) {
        setError("The device could not be enrolled.");
        return;
      }
      setCreateOpen(false);
      setIssuedCode({
        value: enrollment.activationCode,
        title: "Device enrolled",
        description: `${enrollment.device.label} (${enrollment.device.serialNumber}) is unassigned and awaiting approval.`,
      });
      notifyInfo("Device enrolled. Approval is still required.");
      setPage(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The device could not be enrolled. Check your connection and try again.");
    }
  }

  async function updateStatus(device: Pick<DeviceRecord, "id" | "label" | "borderPost">, action: "approve" | "revoke") {
    setError(null);
    try {
      await savingMutation.mutateAsync({ url: "/api/admin/devices", method: "PATCH", body: { id: device.id, action } });
      setRevokeTarget(null);
      notifySuccess(action === "approve" ? "Device approved." : "Device access revoked.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The device status could not be changed. Check your connection and try again.");
    }
  }

  async function reissueActivationCode(device: RevokeTarget) {
    setError(null);
    try {
      const result = await savingMutation.mutateAsync({
        url: "/api/admin/devices",
        method: "PATCH",
        body: { id: device.id, action: "reissue-code" },
      }) as { activationCode?: string; device?: { label: string; serialNumber: string | null } };
      if (!result.activationCode || !result.device) {
        setError("A new activation code could not be issued.");
        return;
      }
      setReissueTarget(null);
      setCopied(false);
      setIssuedCode({
        value: result.activationCode,
        title: "New activation code",
        description: `${result.device.label}${result.device.serialNumber ? ` (${result.device.serialNumber})` : ""} is re-enrolled and must be approved again before activation.`,
      });
      notifyInfo("New code issued. Approve the device before the operator activates it.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A new activation code could not be issued.");
    }
  }

  async function assignDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assignmentTarget) return;
    setError(null);
    try {
      const payload = await savingMutation.mutateAsync({ url: "/api/admin/devices", method: "PATCH", body: { id: assignmentTarget.device.id, action: "assign", borderPostId: assignmentTarget.borderPostId } }) as { requiresApproval?: boolean };
      setAssignmentTarget(null);
      if (payload.requiresApproval) notifyWarning("Device reassigned and is awaiting approval.");
      else notifySuccess("Device border assignment updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The device could not be assigned. Check your connection and try again.");
    }
  }

  async function copyActivationCode() {
    if (!issuedCode) return;
    try {
      await navigator.clipboard.writeText(issuedCode.value);
      setCopied(true);
    } catch {
      setError("Copy was unavailable. Select the activation code and copy it manually.");
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-foreground">Access management</p>
        <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Devices & border posts</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">Enroll and approve operator devices, and manage the border locations they can be assigned to.</p>
      </header>

      <div aria-label="Device administration sections" className="flex w-full gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:w-fit" role="tablist">
        <button aria-controls="borders-panel" aria-selected={tab === "borders"} className={`inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition sm:flex-none ${tab === "borders" ? "bg-primary text-primary-foreground shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`} id="borders-tab" onClick={() => setTab("borders")} role="tab" type="button"><MapPinned aria-hidden="true" className="size-4" />Border posts</button>
        <button aria-controls="devices-panel" aria-selected={tab === "devices"} className={`inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition sm:flex-none ${tab === "devices" ? "bg-primary text-primary-foreground shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`} id="devices-tab" onClick={() => setTab("devices")} role="tab" type="button"><Smartphone aria-hidden="true" className="size-4" />Devices</button>
      </div>

      {tab === "borders" ? <section aria-labelledby="borders-tab" id="borders-panel" role="tabpanel"><BorderPostsManager initialData={initialBorders} /></section> : (
        <section aria-labelledby="devices-tab" id="devices-panel" role="tabpanel" className="space-y-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div><h3 className="text-sm font-semibold text-slate-900">Operator devices</h3><p className="mt-1 text-xs text-slate-500">Devices must be approved before operators can use their activation code.</p></div>
            <button className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" onClick={openCreate} type="button"><CirclePlus aria-hidden="true" className="size-4" />Create device</button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard icon={ShieldCheck} label="Awaiting approval" value={data.summary.enrolled} tone="amber" />
            <SummaryCard icon={Check} label="Approved devices" value={data.summary.approved} tone="green" />
            <SummaryCard icon={ShieldX} label="Revoked devices" value={data.summary.revoked} tone="slate" />
          </div>

          {(error || deviceQuery.isError) && !createOpen && !issuedCode && !revokeTarget && !reissueTarget ? <Notice message={error ?? deviceQuery.error?.message ?? "Devices could not be loaded."} onDismiss={() => setError(null)} tone="error" /> : null}

          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)]" aria-labelledby="device-list-heading">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div><h4 className="text-sm font-semibold text-slate-900" id="device-list-heading">All devices</h4><p className="mt-1 text-[11px] text-slate-500">{data.total} {data.total === 1 ? "device" : "devices"} matching the selected filters</p></div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="relative block sm:w-[240px]"><span className="sr-only">Search devices and border posts</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-ring/50 focus:ring-4 focus:ring-ring/10" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search label or border" type="search" value={search} /></label>
                <label><span className="sr-only">Filter devices by status</span><select className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-ring/50 focus:ring-4 focus:ring-ring/10 sm:w-[160px]" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} value={status}><option value="all">All statuses</option><option value="enrolled">Awaiting approval</option><option value="approved">Approved</option><option value="revoked">Revoked</option></select></label>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left">
                <thead className="bg-slate-50/80"><tr className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"><th className="px-5 py-3.5">Device</th><th className="px-5 py-3.5">Serial number</th><th className="px-5 py-3.5">Assigned border</th><th className="px-5 py-3.5">Enrolled</th><th className="px-5 py-3.5">Status</th><th className="px-5 py-3.5 text-right">Actions</th></tr></thead>
                <tbody className={loading ? "opacity-50 transition-opacity" : ""}>
                  {data.items.map((device) => <tr className="border-t border-slate-100 text-xs text-slate-700" key={device.id}>
                    <td className="px-5 py-4"><div className="flex items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-foreground"><Smartphone aria-hidden="true" className="size-4" /></span><span><span className="block font-semibold text-slate-800">{device.label}</span><span className="mt-0.5 block text-[10px] text-slate-400">{[device.manufacturer, device.model].filter(Boolean).join(" ") || `ID ${device.id.slice(0, 8)}`}</span></span></div></td>
                    <td className="whitespace-nowrap px-5 py-4 font-mono text-[11px] text-slate-600">{device.serialNumber ?? <span className="font-sans italic text-slate-400">Not recorded</span>}</td>
                    <td className="px-5 py-4">{device.borderPost ? <><span className="block font-medium text-slate-700">{device.borderPost.name}</span><span className="mt-0.5 block text-[10px] text-slate-400">{device.borderPost.code}{device.borderPost.active ? "" : " · inactive"}</span></> : <span className="text-[11px] text-amber-700">Not assigned</span>}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-500">{formatDate(device.createdAt)}</td>
                    <td className="px-5 py-4"><StatusBadge status={device.status} /></td>
                    <td className="px-5 py-4"><div className="flex items-center justify-end gap-2">{device.status !== "REVOKED" ? <button className="h-8 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50" disabled={saving || data.borderPosts.length === 0} onClick={() => setAssignmentTarget({ device, borderPostId: data.borderPosts.some((border) => border.id === device.borderPost?.id) ? device.borderPost?.id ?? "" : data.borderPosts[0]?.id ?? "" })} type="button">{device.borderPost ? "Change border" : "Assign border"}</button> : null}{device.status === "ENROLLED" ? <button className="h-8 rounded-lg border border-emerald-200 px-2.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50" disabled={saving || !device.borderPost?.active} onClick={() => void updateStatus(device, "approve")} title={device.borderPost?.active ? "Approve device" : "Assign it to an active border before approval"} type="button">Approve</button> : null}{device.status !== "REVOKED" ? <button className="h-8 rounded-lg border border-amber-200 px-2.5 text-[11px] font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50" disabled={saving} onClick={() => setRevokeTarget(device)} type="button">Revoke</button> : <button className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50" disabled={saving} onClick={() => { setError(null); setReissueTarget(device); }} title="Issue a new activation code and require approval again" type="button"><KeyRound aria-hidden="true" className="size-3.5" />Regenerate code</button>}</div></td>
                  </tr>)}
                  {data.items.length === 0 ? <tr><td className="px-5 py-14 text-center" colSpan={6}><span className="mx-auto flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><Smartphone aria-hidden="true" className="size-5" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No devices found</p><p className="mt-1 text-xs text-slate-500">Adjust your search or create a device record.</p></td></tr> : null}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"><p className="text-[11px] text-slate-500">Page {data.page} of {data.pageCount}</p><div className="flex items-center gap-2"><button aria-label="Previous page" className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} type="button"><ChevronLeft aria-hidden="true" className="size-4" /></button><button aria-label="Next page" className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page >= data.pageCount || loading} onClick={() => setPage((value) => Math.min(data.pageCount, value + 1))} type="button"><ChevronRight aria-hidden="true" className="size-4" /></button></div></div>
          </section>
        </section>
      )}

      {createOpen ? <Dialog title="Create device record" description="Enter inventory details first. You can assign the device to an active border post after it is created." onClose={() => { if (!saving) setCreateOpen(false); }}>
        <form className="mt-5 space-y-4" onSubmit={(event) => void createDevice(event)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">Device name</span><input autoFocus className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-ring/60 focus:ring-4 focus:ring-ring/10" maxLength={120} onChange={(event) => setLabel(event.target.value)} placeholder="For example, Customs desk tablet 1" required value={label} /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">Serial number</span><input autoComplete="off" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm uppercase outline-none focus:border-ring/60 focus:ring-4 focus:ring-ring/10" maxLength={100} onChange={(event) => setSerialNumber(event.target.value)} placeholder="Device manufacturer serial" required value={serialNumber} /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">Manufacturer <span className="font-normal text-slate-400">(optional)</span></span><input autoComplete="off" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-ring/60 focus:ring-4 focus:ring-ring/10" maxLength={100} onChange={(event) => setManufacturer(event.target.value)} placeholder="Manufacturer" value={manufacturer} /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">Model <span className="font-normal text-slate-400">(optional)</span></span><input autoComplete="off" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-ring/60 focus:ring-4 focus:ring-ring/10" maxLength={100} onChange={(event) => setModel(event.target.value)} placeholder="Model name or number" value={model} /></label>
          </div>
          {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={() => setCreateOpen(false)} type="button">Cancel</button><button className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={saving} type="submit">{saving ? "Creating…" : "Create device"}</button></div>
        </form>
      </Dialog> : null}

      {issuedCode ? <Dialog title={issuedCode.title} description={issuedCode.description} onClose={() => { setIssuedCode(null); setCopied(false); setError(null); }}>
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-semibold text-amber-900">Copy this six-digit activation code now</p><p className="mt-1 text-[11px] leading-5 text-amber-800">This one-time code is shown only once. Share it securely with the operator after the device is approved. Never add it to a ticket or audit note.</p></div>
        <label className="mt-4 block"><span className="mb-1.5 block text-xs font-medium text-slate-700">One-time activation code</span><input autoFocus className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-center font-mono text-xl font-semibold tracking-[0.35em] text-slate-800 outline-none focus:border-ring/60 focus:ring-4 focus:ring-ring/10" maxLength={6} onFocus={(event) => event.currentTarget.select()} readOnly value={issuedCode.value} /></label>
        {error ? <p className="mt-2 text-xs text-red-700" role="alert">{error}</p> : null}
        <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90" onClick={() => void copyActivationCode()} type="button"><Copy aria-hidden="true" className="size-3.5" />{copied ? "Copied" : "Copy code"}</button><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" onClick={() => { setIssuedCode(null); setCopied(false); setError(null); }} type="button">Done</button></div>
      </Dialog> : null}

      {assignmentTarget ? <Dialog title="Assign device to border post" description={`Choose the active border location for ${assignmentTarget.device.label}. The device must have an assignment before it can be approved.`} onClose={() => { if (!saving) setAssignmentTarget(null); }}>
        <form className="mt-5 space-y-4" onSubmit={(event) => void assignDevice(event)}>
          <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">Active border post</span><select className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-ring/60 focus:ring-4 focus:ring-ring/10" onChange={(event) => setAssignmentTarget({ ...assignmentTarget, borderPostId: event.target.value })} required value={assignmentTarget.borderPostId}><option disabled value="">Choose a border post</option>{data.borderPosts.map((border) => <option key={border.id} value={border.id}>{border.name} ({border.code})</option>)}</select></label>
          {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={() => setAssignmentTarget(null)} type="button">Cancel</button><button className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={saving || !assignmentTarget.borderPostId} type="submit">{saving ? "Saving…" : "Save assignment"}</button></div>
        </form>
      </Dialog> : null}

      {revokeTarget ? <Dialog title="Revoke device access?" description={`${revokeTarget.label} will no longer be able to access the operator workspace${revokeTarget.borderPost ? ` at ${revokeTarget.borderPost.name}` : ""}.`} onClose={() => { if (!saving) setRevokeTarget(null); }}>
        {error ? <p className="mt-4 text-xs text-red-700" role="alert">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={() => setRevokeTarget(null)} type="button">Cancel</button><button className="h-9 rounded-xl bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60" disabled={saving} onClick={() => void updateStatus(revokeTarget, "revoke")} type="button">{saving ? "Revoking…" : "Revoke device"}</button></div>
      </Dialog> : null}

      {reissueTarget ? <Dialog title="Regenerate device code?" description={`${reissueTarget.label} will be re-enrolled with a new one-time code. Any existing device credential will stop working, and this device must be approved again before activation.`} onClose={() => { if (!saving) setReissueTarget(null); }}>
        {error ? <p className="mt-4 text-xs text-red-700" role="alert">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={() => setReissueTarget(null)} type="button">Cancel</button><button className="inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={saving} onClick={() => void reissueActivationCode(reissueTarget)} type="button"><KeyRound aria-hidden="true" className="size-3.5" />{saving ? "Generating…" : "Generate new code"}</button></div>
      </Dialog> : null}
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, tone }: { icon: LucideIcon; label: string; value: number; tone: "amber" | "green" | "slate" }) {
  const styles = { amber: "bg-amber-50 text-amber-700", green: "bg-emerald-50 text-emerald-700", slate: "bg-slate-100 text-slate-600" };
  return <article className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)]"><span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${styles[tone]}`}><Icon aria-hidden="true" className="size-4" /></span><div><p className="text-[11px] text-slate-500">{label}</p><p className="mt-0.5 text-lg font-semibold leading-5 text-slate-900">{value}</p></div></article>;
}

function StatusBadge({ status }: { status: DeviceStatusValue }) {
  const label = status === "ENROLLED" ? "Awaiting approval" : status === "APPROVED" ? "Approved" : "Revoked";
  const style = status === "ENROLLED" ? "bg-amber-50 text-amber-700" : status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500";
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${style}`}><span className={`size-1.5 rounded-full ${status === "ENROLLED" ? "bg-amber-500" : status === "APPROVED" ? "bg-emerald-500" : "bg-slate-400"}`} />{label}</span>;
}

function Notice({ message, onDismiss, tone }: { message: string; onDismiss: () => void; tone: "error" | "success" }) {
  const good = tone === "success";
  return <div className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-xs ${good ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`} role={good ? "status" : "alert"}><span className="inline-flex items-center gap-2">{good ? <Check aria-hidden="true" className="size-4" /> : null}{message}</span><button aria-label="Dismiss message" className="rounded p-0.5 hover:bg-black/5" onClick={onDismiss} type="button"><X aria-hidden="true" className="size-4" /></button></div>;
}

function Dialog({ title, description, children, onClose }: { title: string; description: string; children: ReactNode; onClose: () => void }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section aria-labelledby="device-dialog-title" aria-modal="true" className="my-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6" role="dialog"><div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-foreground">Device management</p><h3 className="mt-1 text-lg font-semibold text-slate-900" id="device-dialog-title">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></div><button aria-label="Close dialog" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={onClose} type="button"><X aria-hidden="true" className="size-4" /></button></div>{children}</section></div>;
}
