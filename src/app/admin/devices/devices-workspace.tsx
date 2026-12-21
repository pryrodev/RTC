"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Copy,
  KeyRound,
  MapPinned,
  Search,
  ShieldCheck,
  ShieldX,
  Smartphone,
  X,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { notifyInfo, notifySuccess, notifyWarning } from "@/lib/notifications";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { Dialog as DialogRoot, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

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
type DevicesWorkspaceProps = { initialDevices: DevicePageData; initialSearch?: string };
type IssuedCode = { value: string; title: string; description: string };
type DeviceTarget = Pick<DeviceRecord, "id" | "label" | "serialNumber" | "borderPost">;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kigali" }).format(new Date(value));
}

export default function DevicesWorkspace({ initialDevices, initialSearch = "" }: DevicesWorkspaceProps) {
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
  const [revokeTarget, setRevokeTarget] = useState<DeviceTarget | null>(null);
  const [reissueTarget, setReissueTarget] = useState<DeviceTarget | null>(null);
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
  const mutation = useAdminResourceMutation("devices");
  const isSaving = mutation.isPending;
  const isLoading = deviceQuery.isFetching;
  const pageCount = Math.max(data.pageCount, 1);
  const hasFilters = Boolean(search || status !== "all");
  const modalOpen = createOpen || Boolean(assignmentTarget || issuedCode || revokeTarget || reissueTarget);

  function openCreate() {
    setLabel("");
    setSerialNumber("");
    setManufacturer("");
    setModel("");
    setError(null);
    setCreateOpen(true);
  }

  function clearFilters() {
    setSearch("");
    setStatus("all");
    setPage(1);
  }

  async function createDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const result = await mutation.mutateAsync({
        url: "/api/admin/devices",
        method: "POST",
        body: { label, serialNumber, ...(manufacturer.trim() ? { manufacturer } : {}), ...(model.trim() ? { model } : {}) },
      }) as { activationCode?: string; device?: { label: string; serialNumber: string | null } };
      if (!result.activationCode || !result.device) {
        setError("The device could not be enrolled.");
        return;
      }
      setCreateOpen(false);
      setCopied(false);
      setIssuedCode({
        value: result.activationCode,
        title: "Device enrolled",
        description: `${result.device.label}${result.device.serialNumber ? ` · ${result.device.serialNumber}` : ""} is unassigned and awaiting approval.`,
      });
      notifyInfo("Device enrolled. Approval is still required.");
      setPage(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The device could not be enrolled. Check your connection and try again.");
    }
  }

  async function updateStatus(device: DeviceTarget, action: "approve" | "revoke") {
    setError(null);
    try {
      await mutation.mutateAsync({ url: "/api/admin/devices", method: "PATCH", body: { id: device.id, action } });
      setRevokeTarget(null);
      notifySuccess(action === "approve" ? "Device approved." : "Device access revoked.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The device status could not be changed. Check your connection and try again.");
    }
  }

  async function reissueActivationCode(device: DeviceTarget) {
    setError(null);
    try {
      const result = await mutation.mutateAsync({ url: "/api/admin/devices", method: "PATCH", body: { id: device.id, action: "reissue-code" } }) as {
        activationCode?: string;
        device?: { label: string; serialNumber: string | null };
      };
      if (!result.activationCode || !result.device) {
        setError("A new activation code could not be issued.");
        return;
      }
      setReissueTarget(null);
      setCopied(false);
      setIssuedCode({
        value: result.activationCode,
        title: "New activation code",
        description: `${result.device.label}${result.device.serialNumber ? ` · ${result.device.serialNumber}` : ""} must be approved again before activation.`,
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
      const result = await mutation.mutateAsync({
        url: "/api/admin/devices",
        method: "PATCH",
        body: { id: assignmentTarget.device.id, action: "assign", borderPostId: assignmentTarget.borderPostId },
      }) as { requiresApproval?: boolean };
      setAssignmentTarget(null);
      if (result.requiresApproval) notifyWarning("Device reassigned and is awaiting approval.");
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
      notifySuccess("Activation code copied.");
    } catch {
      setError("Copy was unavailable. Select the activation code and copy it manually.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Enroll, assign, approve, or revoke devices used to access operator workspaces.</p>
        <Button className="w-full sm:w-auto" onClick={openCreate} type="button"><CirclePlus aria-hidden="true" data-icon="inline-start" />Enroll device</Button>
      </div>

      <StatCardGroup>
        <StatCard detail="Waiting for approval" icon={ShieldCheck} label="Enrolled" value={data.summary.enrolled} />
        <StatCard detail="Approved for operator access" icon={Check} label="Approved" value={data.summary.approved} />
        <StatCard detail="Access disabled" icon={Ban} label="Revoked" value={data.summary.revoked} />
      </StatCardGroup>

      {(error || deviceQuery.isError) && !modalOpen ? (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
          <p>{error ?? deviceQuery.error?.message ?? "Devices could not be loaded."}</p>
          {error ? <Button aria-label="Dismiss error" onClick={() => setError(null)} size="icon-sm" type="button" variant="ghost"><X aria-hidden="true" /></Button> : null}
        </div>
      ) : null}

      <Frame aria-busy={isLoading} aria-label="Device records" className="gap-0" spacing="sm">
        <FrameHeader className="gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-3">
              <FrameTitle>Device records</FrameTitle>
              <span className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "device" : "devices"}</span>
            </div>
            {hasFilters ? <Button onClick={clearFilters} size="sm" type="button" variant="ghost">Clear filters</Button> : null}
          </div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(16rem,1fr)_13rem]">
            <label className="min-w-0">
              <span className="sr-only">Search device records by label, serial number, manufacturer, model, or border</span>
              <InputGroup className="h-11 sm:h-10">
                <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput className="h-full text-base" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search devices or border posts" type="search" value={search} />
              </InputGroup>
            </label>
            <label>
              <span className="sr-only">Filter devices by status</span>
              <NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} value={status}>
                <NativeSelectOption value="all">All statuses</NativeSelectOption>
                <NativeSelectOption value="enrolled">Awaiting approval</NativeSelectOption>
                <NativeSelectOption value="approved">Approved</NativeSelectOption>
                <NativeSelectOption value="revoked">Revoked</NativeSelectOption>
              </NativeSelect>
            </label>
          </div>
        </FrameHeader>

        <FramePanel className="min-w-0 p-0">
          {data.items.length ? (
            <Table className="min-w-[960px]">
              <TableHeader className="bg-muted/60">
                <TableRow className="border-border/70 hover:bg-transparent">
                  <TableHead className="h-11 px-4">Device</TableHead>
                  <TableHead className="h-11 px-4">Serial number</TableHead>
                  <TableHead className="h-11 px-4">Assigned border</TableHead>
                  <TableHead className="h-11 px-4">Last active</TableHead>
                  <TableHead className="h-11 px-4">Status</TableHead>
                  <TableHead className="h-11 px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody aria-busy={isLoading} className={isLoading ? "opacity-60 transition-opacity" : undefined}>
                {data.items.map((device) => (
                  <TableRow className="min-h-16" key={device.id}>
                    <TableCell className="px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Smartphone aria-hidden="true" className="size-4" /></span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{device.label}</span>
                          <span className="mt-0.5 block truncate text-sm text-muted-foreground">{[device.manufacturer, device.model].filter(Boolean).join(" ") || "Device details not recorded"}</span>
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-4 py-3 font-mono text-sm text-muted-foreground">{device.serialNumber ?? <span className="font-sans italic">Not recorded</span>}</TableCell>
                    <TableCell className="px-4 py-3">
                      {device.borderPost ? (
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-medium">{device.borderPost.name}</span>
                          {!device.borderPost.active ? <Badge size="lg" variant="warning-light">Inactive</Badge> : <span className="text-sm text-muted-foreground">{device.borderPost.code}</span>}
                        </div>
                      ) : <span className="text-sm text-muted-foreground">Not assigned</span>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-4 py-3 text-sm text-muted-foreground">{device.lastSeenAt ? formatDate(device.lastSeenAt) : "Never"}</TableCell>
                    <TableCell className="px-4 py-3"><StatusBadge status={device.status} /></TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {device.status !== "REVOKED" ? (
                          <RowActionButton
                            disabled={isSaving || data.borderPosts.length === 0}
                            icon={MapPinned}
                            label={device.borderPost ? "Change border assignment" : "Assign border post"}
                            onClick={() => setAssignmentTarget({
                              device,
                              borderPostId: data.borderPosts.some((border) => border.id === device.borderPost?.id)
                                ? device.borderPost?.id ?? ""
                                : data.borderPosts[0]?.id ?? "",
                            })}
                            tone="neutral"
                          />
                        ) : null}
                        {device.status === "ENROLLED" ? (
                          <RowActionButton disabled={isSaving || !device.borderPost?.active} icon={Check} label={device.borderPost?.active ? "Approve device" : "Assign an active border post before approval"} onClick={() => void updateStatus(device, "approve")} tone="approve" />
                        ) : null}
                        {device.status !== "REVOKED" ? (
                          <RowActionButton icon={ShieldX} label="Revoke device access" onClick={() => { setError(null); setRevokeTarget(device); }} tone="revoke" />
                        ) : (
                          <RowActionButton icon={KeyRound} label="Generate a new activation code" onClick={() => { setError(null); setReissueTarget(device); }} tone="neutral" />
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 py-10 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Smartphone aria-hidden="true" className="size-5" /></span>
              <p className="mt-3 font-medium">{hasFilters ? "No matching devices" : "No devices enrolled"}</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">{hasFilters ? "Try a different search or clear the filters." : "Enroll a device to begin managing operator access."}</p>
              {hasFilters ? <Button className="mt-4" onClick={clearFilters} size="sm" type="button" variant="outline">Clear filters</Button> : <Button className="mt-4" onClick={openCreate} size="sm" type="button">Enroll device</Button>}
            </div>
          )}
        </FramePanel>

        {data.items.length ? (
          <FrameFooter className="flex-row items-center justify-between gap-3">
            <p aria-live="polite" className="text-sm text-muted-foreground">Showing {(page - 1) * data.pageSize + 1}–{Math.min(page * data.pageSize, data.total)} of {data.total}</p>
            <nav aria-label="Device pages" className="flex items-center gap-1">
              <Button aria-label="Previous page" disabled={page <= 1 || isLoading} onClick={() => setPage((value) => Math.max(1, value - 1))} size="icon-sm" type="button" variant="outline"><ChevronLeft aria-hidden="true" /></Button>
              <span className="min-w-20 px-2 text-center text-sm text-muted-foreground">{page} / {pageCount}</span>
              <Button aria-label="Next page" disabled={page >= pageCount || isLoading} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} size="icon-sm" type="button" variant="outline"><ChevronRight aria-hidden="true" /></Button>
            </nav>
          </FrameFooter>
        ) : null}
      </Frame>

      {createOpen ? (
        <Dialog title="Enroll device" description="Add the inventory record. The device must be assigned and approved before it can be used." onClose={() => { if (!isSaving) setCreateOpen(false); }}>
          <form className="space-y-4 p-5 sm:p-6" onSubmit={(event) => void createDevice(event)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5"><span className="font-medium">Device name</span><Input autoFocus className="h-11 text-base" maxLength={120} minLength={2} onChange={(event) => setLabel(event.target.value)} placeholder="e.g. Border desk tablet" required value={label} /></label>
              <label className="block space-y-1.5"><span className="font-medium">Serial number</span><Input autoComplete="off" className="h-11 text-base uppercase" maxLength={100} minLength={2} onChange={(event) => setSerialNumber(event.target.value)} placeholder="Enter the manufacturer serial" required value={serialNumber} /></label>
              <label className="block space-y-1.5"><span className="font-medium">Manufacturer <span className="font-normal text-muted-foreground">(optional)</span></span><Input autoComplete="off" className="h-11 text-base" maxLength={100} onChange={(event) => setManufacturer(event.target.value)} placeholder="e.g. Samsung" value={manufacturer} /></label>
              <label className="block space-y-1.5"><span className="font-medium">Model <span className="font-normal text-muted-foreground">(optional)</span></span><Input autoComplete="off" className="h-11 text-base" maxLength={100} onChange={(event) => setModel(event.target.value)} placeholder="Model name or number" value={model} /></label>
            </div>
            {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
            <DialogFooter className="-mx-5 -mb-5 flex-row justify-end sm:-mx-6 sm:-mb-6">
              <Button disabled={isSaving} onClick={() => setCreateOpen(false)} size="sm" type="button" variant="outline">Cancel</Button>
              <Button disabled={isSaving} size="sm" type="submit">{isSaving ? "Enrolling…" : "Enroll device"}</Button>
            </DialogFooter>
          </form>
        </Dialog>
      ) : null}

      {issuedCode ? (
        <Dialog title={issuedCode.title} description={issuedCode.description} onClose={() => { setIssuedCode(null); setCopied(false); setError(null); }}>
          <div className="space-y-4 p-5 sm:p-6">
            <div className="rounded-lg border border-warning/25 bg-warning/5 p-3.5">
              <p className="font-medium text-warning-foreground">Copy this one-time code now</p>
              <p className="mt-1 text-sm text-warning-foreground/80">It is shown once. Share it securely after approval; don’t add it to tickets or audit notes.</p>
            </div>
            <div>
              <label className="mb-1.5 block font-medium" htmlFor="device-activation-code">Activation code</label>
              <InputGroup className="h-12">
                <InputGroupInput autoFocus className="text-center font-mono text-xl font-semibold tracking-[0.3em]" id="device-activation-code" maxLength={6} onFocus={(event) => event.currentTarget.select()} readOnly value={issuedCode.value} />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton aria-label={copied ? "Activation code copied" : "Copy activation code"} onClick={() => void copyActivationCode()} title={copied ? "Copied" : "Copy code"}>
                    {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </div>
            {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
            <DialogFooter className="-mx-5 -mb-5 flex-row justify-end sm:-mx-6 sm:-mb-6">
              <Button onClick={() => { setIssuedCode(null); setCopied(false); setError(null); }} size="sm" type="button">Done</Button>
            </DialogFooter>
          </div>
        </Dialog>
      ) : null}

      {assignmentTarget ? (
        <Dialog title="Assign device to a border" description={`Choose an active location for ${assignmentTarget.device.label}. Changing an approved device’s border requires approval again.`} onClose={() => { if (!isSaving) setAssignmentTarget(null); }}>
          <form className="space-y-4 p-5 sm:p-6" onSubmit={(event) => void assignDevice(event)}>
            <label className="block space-y-1.5">
              <span className="font-medium">Active border post</span>
              <NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => setAssignmentTarget({ ...assignmentTarget, borderPostId: event.target.value })} required value={assignmentTarget.borderPostId}>
                <NativeSelectOption disabled value="">Choose a border post</NativeSelectOption>
                {data.borderPosts.map((border) => <NativeSelectOption key={border.id} value={border.id}>{border.name} · {border.code}</NativeSelectOption>)}
              </NativeSelect>
            </label>
            {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
            <DialogFooter className="-mx-5 -mb-5 flex-row justify-end sm:-mx-6 sm:-mb-6">
              <Button disabled={isSaving} onClick={() => setAssignmentTarget(null)} size="sm" type="button" variant="outline">Cancel</Button>
              <Button disabled={isSaving || !assignmentTarget.borderPostId} size="sm" type="submit">{isSaving ? "Saving…" : "Save assignment"}</Button>
            </DialogFooter>
          </form>
        </Dialog>
      ) : null}

      {revokeTarget ? (
        <Dialog title="Revoke device access?" description={`${revokeTarget.label} will no longer be able to access the operator workspace${revokeTarget.borderPost ? ` at ${revokeTarget.borderPost.name}` : ""}. The device will need a new activation code to be used again.`} onClose={() => { if (!isSaving) setRevokeTarget(null); }}>
          {error ? <p className="px-5 pt-4 text-sm text-destructive sm:px-6" role="alert">{error}</p> : null}
          <DialogFooter className="m-0 flex-row justify-end pb-6">
            <div className="ml-auto flex w-fit flex-none gap-2">
              <Button disabled={isSaving} onClick={() => setRevokeTarget(null)} size="sm" type="button" variant="outline">Cancel</Button>
              <Button className="border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={isSaving} onClick={() => void updateStatus(revokeTarget, "revoke")} size="sm" type="button">{isSaving ? "Revoking…" : "Revoke device"}</Button>
            </div>
          </DialogFooter>
        </Dialog>
      ) : null}

      {reissueTarget ? (
        <Dialog title="Generate a new activation code?" description={`${reissueTarget.label} will be re-enrolled with a new code. The existing credential will stop working, and approval will be required again.`} onClose={() => { if (!isSaving) setReissueTarget(null); }}>
          {error ? <p className="px-5 pt-4 text-sm text-destructive sm:px-6" role="alert">{error}</p> : null}
          <DialogFooter className="m-0 flex-row justify-end pb-6">
            <div className="ml-auto flex w-fit flex-none gap-2">
              <Button disabled={isSaving} onClick={() => setReissueTarget(null)} size="sm" type="button" variant="outline">Cancel</Button>
              <Button disabled={isSaving} onClick={() => void reissueActivationCode(reissueTarget)} size="sm" type="button"><KeyRound aria-hidden="true" data-icon="inline-start" />{isSaving ? "Generating…" : "Generate code"}</Button>
            </div>
          </DialogFooter>
        </Dialog>
      ) : null}
    </div>
  );
}

function StatusBadge({ status }: { status: DeviceStatusValue }) {
  if (status === "ENROLLED") return <Badge radius="full" size="lg" variant="warning-light">Awaiting approval</Badge>;
  if (status === "APPROVED") return <Badge radius="full" size="lg" variant="success-light">Approved</Badge>;
  return <Badge radius="full" size="lg" variant="outline">Revoked</Badge>;
}

function RowActionButton({ icon: Icon, label, onClick, tone, disabled = false }: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  tone: "neutral" | "approve" | "revoke";
  disabled?: boolean;
}) {
  const toneClass = {
    neutral: "border-border bg-background text-foreground hover:bg-muted",
    approve: "border-success/35 bg-success/10 text-success-foreground hover:bg-success/20",
    revoke: "border-destructive/35 bg-destructive/5 text-destructive hover:bg-destructive/10",
  }[tone];
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={<Button aria-label={label} className={toneClass} disabled={disabled} onClick={onClick} size="icon-sm" type="button" variant="outline" />}>
        <Icon aria-hidden="true" />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={6}>
          <Tooltip.Popup className="z-50 rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md">{label}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function Dialog({ title, description, children, onClose }: { title: string; description: string; children: ReactNode; onClose: () => void }) {
  return (
    <DialogRoot onOpenChange={(open) => { if (!open) onClose(); }} open>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton>
        <DialogHeader className="border-b border-border px-5 py-4 pr-12 sm:px-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </DialogRoot>
  );
}
