"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import {
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  KeyRound,
  Pencil,
  Power,
  PowerOff,
  Search,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Frame, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { notifySuccess } from "@/lib/notifications";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";

type BorderChoice = { id: string; code: string; name: string };
type Assignment = BorderChoice & { active: boolean; assigned: boolean };
type Operator = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  active: boolean;
  createdAt: string;
  assignments: Assignment[];
};
type OperatorPageData = {
  items: Operator[];
  borderPosts: BorderChoice[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};
type OperatorsManagerProps = { initialData: OperatorPageData; initialSearch?: string };
type EditorState = { mode: "create" } | { mode: "edit"; operator: Operator };
type StatusConfirmation = { operator: Operator; active: boolean };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kigali" }).format(new Date(value));
}

export default function OperatorsManager({ initialData, initialSearch = "" }: OperatorsManagerProps) {
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [statusConfirmation, setStatusConfirmation] = useState<StatusConfirmation | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [selectedBorders, setSelectedBorders] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const params = useMemo(() => new URLSearchParams({ search, status, page: String(page) }), [page, search, status]);
  const listQuery = useAdminResourceQuery<OperatorPageData>({
    resource: "operators",
    url: `/api/admin/users?${params}`,
    filters: { search, status, page },
    initialData: search === initialSearch && status === "all" && page === 1 ? initialData : undefined,
  });
  const data = listQuery.data ?? initialData;
  const mutation = useAdminResourceMutation(["operators"]);
  const isSaving = mutation.isPending;
  const isLoading = listQuery.isFetching;
  const pageCount = Math.max(data.pageCount, 1);
  const hasFilters = Boolean(search || status !== "all");
  const unavailableAssignedBorders = editor?.mode === "edit"
    ? editor.operator.assignments.filter((assignment) => assignment.assigned && !assignment.active)
    : [];

  function openCreate() {
    setName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setSelectedBorders([]);
    setError(null);
    setEditor({ mode: "create" });
  }

  function openEdit(operator: Operator) {
    setName(operator.name);
    setEmail(operator.email);
    setPhone(operator.phone ?? "");
    setPassword("");
    setSelectedBorders(operator.assignments.filter((assignment) => assignment.assigned && assignment.active).map((assignment) => assignment.id));
    setError(null);
    setEditor({ mode: "edit", operator });
  }

  function closeEditor() {
    if (isSaving) return;
    setEditor(null);
    setPassword("");
    setError(null);
  }

  function clearFilters() {
    setSearch("");
    setStatus("all");
    setPage(1);
  }

  function toggleBorder(id: string) {
    setSelectedBorders((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  async function saveOperator(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    setError(null);

    try {
      await mutation.mutateAsync({
        url: "/api/admin/users",
        method: editor.mode === "create" ? "POST" : "PATCH",
        body: editor.mode === "create"
          ? { name, email, phone, password, borderPostIds: selectedBorders }
          : { userId: editor.operator.id, phone, borderPostIds: selectedBorders },
      });
      setEditor(null);
      setPassword("");
      notifySuccess(editor.mode === "create" ? "Operator account created." : "Operator details and assignments updated.");
      setPage(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The operator could not be saved. Check your connection and try again.");
    }
  }

  async function changeStatus() {
    if (!statusConfirmation) return;
    setError(null);
    try {
      await mutation.mutateAsync({
        url: "/api/admin/users",
        method: "PATCH",
        body: { userId: statusConfirmation.operator.id, active: statusConfirmation.active },
      });
      setStatusConfirmation(null);
      notifySuccess(statusConfirmation.active ? "Operator account activated." : "Operator account deactivated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The account status could not be changed. Check your connection and try again.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Manage border operator accounts, contact details, and active border assignments.</p>
        <Button className="w-full sm:w-auto" disabled={data.borderPosts.length === 0} onClick={openCreate} type="button">
          <CirclePlus aria-hidden="true" data-icon="inline-start" />
          Add operator
        </Button>
      </div>

      {data.borderPosts.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4 text-sm text-warning-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>No active border posts are available for operator assignments.</span>
          <Button nativeButton={false} render={<Link href="/admin/borders" />} size="sm" type="button" variant="outline">Manage border posts</Button>
        </div>
      ) : null}

      {(error || listQuery.isError) && !editor && !statusConfirmation ? (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
          <p>{error ?? listQuery.error?.message ?? "Operator accounts could not be loaded."}</p>
          {error ? <Button aria-label="Dismiss error" onClick={() => setError(null)} size="icon-sm" type="button" variant="ghost"><X aria-hidden="true" /></Button> : null}
        </div>
      ) : null}

      <Frame aria-busy={isLoading} aria-label="Operator accounts" className="gap-0" spacing="sm">
        <FrameHeader className="gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-3">
              <FrameTitle>Operator accounts</FrameTitle>
              <span className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "account" : "accounts"}</span>
            </div>
            {hasFilters ? <Button onClick={clearFilters} size="sm" type="button" variant="ghost">Clear filters</Button> : null}
          </div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(16rem,1fr)_12rem]">
            <label className="min-w-0">
              <span className="sr-only">Search operators by name or email</span>
              <InputGroup className="h-11 sm:h-10">
                <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput
                  className="h-full text-base"
                  onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  placeholder="Search name or email"
                  type="search"
                  value={search}
                />
              </InputGroup>
            </label>
            <label>
              <span className="sr-only">Filter by account status</span>
              <NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} value={status}>
                <NativeSelectOption value="all">All statuses</NativeSelectOption>
                <NativeSelectOption value="active">Active</NativeSelectOption>
                <NativeSelectOption value="inactive">Inactive</NativeSelectOption>
              </NativeSelect>
            </label>
          </div>
        </FrameHeader>

        <FramePanel className="min-w-0 p-0">
          {data.items.length ? (
            <Table className="min-w-[900px]">
              <TableHeader className="bg-muted/60">
                <TableRow className="border-border/70 hover:bg-transparent">
                  <TableHead className="h-11 px-4">Operator</TableHead>
                  <TableHead className="h-11 px-4">Border assignments</TableHead>
                  <TableHead className="h-11 px-4">Created</TableHead>
                  <TableHead className="h-11 px-4">Account</TableHead>
                  <TableHead className="h-11 px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody aria-busy={isLoading} className={isLoading ? "opacity-60 transition-opacity" : undefined}>
                {data.items.map((operator) => {
                  const assignments = operator.assignments.filter((assignment) => assignment.assigned);
                  return (
                    <TableRow className="min-h-16" key={operator.id}>
                      <TableCell className="px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><UserRound aria-hidden="true" className="size-4" /></span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{operator.name}</span>
                            <span className="mt-0.5 block truncate text-sm text-muted-foreground">{operator.email}</span>
                            {operator.phone ? <span className="mt-0.5 block truncate text-sm text-muted-foreground">{operator.phone}</span> : null}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        {assignments.length ? (
                          <div className="flex max-w-[340px] flex-wrap gap-1.5">
                            {assignments.map((assignment) => (
                              <Badge key={assignment.id} radius="default" size="lg" variant={assignment.active ? "outline" : "warning-light"}>
                                {assignment.name}{assignment.active ? "" : " · inactive"}
                              </Badge>
                            ))}
                          </div>
                        ) : <span className="text-sm text-muted-foreground">No border assignments</span>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(operator.createdAt)}</TableCell>
                      <TableCell className="px-4 py-3">
                        <Badge className="gap-1.5" radius="full" size="lg" variant={operator.active ? "success-light" : "outline"}>
                          <span aria-hidden="true" className={`size-1.5 rounded-full ${operator.active ? "bg-success" : "bg-muted-foreground/60"}`} />
                          {operator.active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <RowActionButton icon={Pencil} label={`Manage ${operator.name}`} onClick={() => openEdit(operator)} tone="edit" />
                          <RowActionButton
                            icon={operator.active ? PowerOff : Power}
                            label={`${operator.active ? "Deactivate" : "Activate"} ${operator.name}`}
                            onClick={() => { setError(null); setStatusConfirmation({ operator, active: !operator.active }); }}
                            tone={operator.active ? "deactivate" : "activate"}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 py-10 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Users aria-hidden="true" className="size-5" /></span>
              <p className="mt-3 font-medium">{hasFilters ? "No matching operators" : "No operator accounts yet"}</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">{hasFilters ? "Try a different search or clear the filters." : "Create an operator account and assign an active border post."}</p>
              {hasFilters ? <Button className="mt-4" onClick={clearFilters} size="sm" type="button" variant="outline">Clear filters</Button> : data.borderPosts.length ? <Button className="mt-4" onClick={openCreate} size="sm" type="button">Add operator</Button> : null}
            </div>
          )}
        </FramePanel>

        {data.items.length ? (
          <FrameFooter className="flex-row items-center justify-between gap-3">
            <p aria-live="polite" className="text-sm text-muted-foreground">Showing {(page - 1) * data.pageSize + 1}–{Math.min(page * data.pageSize, data.total)} of {data.total}</p>
            <nav aria-label="Operator account pages" className="flex items-center gap-1">
              <Button aria-label="Previous page" disabled={page <= 1 || isLoading} onClick={() => setPage((value) => Math.max(1, value - 1))} size="icon-sm" type="button" variant="outline"><ChevronLeft aria-hidden="true" /></Button>
              <span className="min-w-20 px-2 text-center text-sm text-muted-foreground">{page} / {pageCount}</span>
              <Button aria-label="Next page" disabled={page >= pageCount || isLoading} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} size="icon-sm" type="button" variant="outline"><ChevronRight aria-hidden="true" /></Button>
            </nav>
          </FrameFooter>
        ) : null}
      </Frame>

      <Dialog onOpenChange={(open) => { if (!open) closeEditor(); }} open={editor !== null}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-3xl" showCloseButton>
          <DialogHeader className="border-b border-border px-5 py-4 pr-12 sm:px-6">
            <DialogTitle>{editor?.mode === "create" ? "Create operator account" : "Manage operator"}</DialogTitle>
            <DialogDescription>{editor?.mode === "create" ? "Create the login and assign at least one active border post." : "Update contact details and active border assignments."}</DialogDescription>
          </DialogHeader>
          <form className="max-h-[75dvh] space-y-4 overflow-y-auto p-5 sm:p-6" onSubmit={(event) => void saveOperator(event)}>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(17rem,0.9fr)]">
              <div className="space-y-4">
                {editor?.mode === "create" ? (
                  <>
                    <label className="block space-y-1.5"><span className="font-medium">Full name</span><Input autoComplete="name" className="h-11 text-base" maxLength={160} minLength={2} onChange={(event) => setName(event.target.value)} placeholder="Enter full name" required value={name} /></label>
                    <label className="block space-y-1.5"><span className="font-medium">Email address</span><Input autoComplete="email" className="h-11 text-base" onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" required type="email" value={email} /></label>
                    <label className="block space-y-1.5"><span className="font-medium">Phone number <span className="font-normal text-muted-foreground">(optional)</span></span><Input autoComplete="tel" className="h-11 text-base" maxLength={30} onChange={(event) => setPhone(event.target.value)} placeholder="+250…" type="tel" value={phone} /></label>
                    <label className="block space-y-1.5"><span className="font-medium">Initial password</span><Input autoComplete="new-password" className="h-11 text-base" minLength={12} onChange={(event) => setPassword(event.target.value)} placeholder="Enter a temporary password" required type="password" value={password} /><span className="block text-sm text-muted-foreground">At least 12 characters. It cannot be viewed again after creation.</span></label>
                  </>
                ) : editor ? (
                  <>
                    <div>
                      <p className="font-medium">{editor.operator.name}</p>
                      <p className="text-sm text-muted-foreground">{editor.operator.email}</p>
                    </div>
                    <label className="block space-y-1.5"><span className="font-medium">Phone number <span className="font-normal text-muted-foreground">(optional)</span></span><Input autoComplete="tel" className="h-11 text-base" maxLength={30} onChange={(event) => setPhone(event.target.value)} placeholder="+250…" type="tel" value={phone} /></label>
                    <div className="flex gap-2 rounded-lg bg-info/10 p-3 text-sm text-info-foreground">
                      <KeyRound aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                      <p>Device approval is managed separately. Operators need an approved device and an active border assignment to access the workspace.</p>
                    </div>
                  </>
                ) : null}
              </div>

              <fieldset className="min-w-0 rounded-xl border border-border p-3.5">
                <legend className="px-1 font-medium">Active border assignments <span className="text-muted-foreground">({selectedBorders.length})</span></legend>
                {unavailableAssignedBorders.length ? (
                  <p className="mb-2 rounded-lg bg-warning/10 p-2.5 text-sm text-warning-foreground">Saved assignments to inactive border posts will be removed when you save. Inactive locations cannot be assigned.</p>
                ) : null}
                {data.borderPosts.length ? (
                  <div className="max-h-64 space-y-1 overflow-y-auto">
                    {data.borderPosts.map((border) => (
                      <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 hover:bg-muted/60" key={border.id}>
                        <Checkbox checked={selectedBorders.includes(border.id)} onCheckedChange={() => toggleBorder(border.id)} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{border.name}</span>
                          <span className="mt-0.5 block text-sm text-muted-foreground">{border.code}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                ) : <p className="py-3 text-sm text-muted-foreground">No active border posts are available.</p>}
                {selectedBorders.length === 0 ? <p className="mt-2 text-sm text-destructive">Select at least one active border post.</p> : null}
              </fieldset>
            </div>

            {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
            <DialogFooter className="-mx-5 -mb-5 flex-row justify-end sm:-mx-6 sm:-mb-6">
              <Button disabled={isSaving} onClick={closeEditor} size="sm" type="button" variant="outline">Cancel</Button>
              <Button disabled={isSaving || selectedBorders.length === 0} size="sm" type="submit">
                {isSaving ? "Saving…" : editor?.mode === "create" ? "Create operator" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={(open) => { if (!open && !isSaving) { setStatusConfirmation(null); setError(null); } }} open={statusConfirmation !== null}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md" showCloseButton>
          <DialogHeader className="border-b border-border px-5 py-4 pr-12 sm:px-6">
            <DialogTitle>{statusConfirmation?.active ? "Activate operator?" : "Deactivate operator?"}</DialogTitle>
            <DialogDescription>
              {statusConfirmation?.active
                ? `${statusConfirmation.operator.name} will be able to sign in again. An active border assignment is required.`
                : `${statusConfirmation?.operator.name} will lose access and their current sessions will be revoked.`}
            </DialogDescription>
          </DialogHeader>
          {error ? <p className="px-5 pt-4 text-sm text-destructive" role="alert">{error}</p> : null}
          <DialogFooter className="flex-row justify-end pb-6">
            <div className="ml-auto flex w-fit flex-none gap-2 px-2">
              <Button disabled={isSaving} onClick={() => { setStatusConfirmation(null); setError(null); }} size="sm" type="button" variant="outline">Cancel</Button>
              <Button
                className={statusConfirmation?.active ? "border-success bg-success text-success-foreground hover:bg-success/90" : "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90"}
                disabled={isSaving}
                onClick={() => void changeStatus()}
                size="sm"
                type="button"
              >
                {isSaving ? "Saving…" : statusConfirmation?.active ? "Activate" : "Deactivate"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RowActionButton({ icon: Icon, label, onClick, tone }: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  tone: "edit" | "activate" | "deactivate";
}) {
  const toneClass = {
    edit: "border-primary/40 bg-primary/10 text-primary hover:bg-primary/20",
    activate: "border-success/35 bg-success/10 text-success-foreground hover:bg-success/20",
    deactivate: "border-destructive/35 bg-destructive/5 text-destructive hover:bg-destructive/10",
  }[tone];
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={<Button aria-label={label} className={toneClass} onClick={onClick} size="icon-sm" type="button" variant="outline" />}>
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
