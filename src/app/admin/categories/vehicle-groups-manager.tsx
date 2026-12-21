"use client";

import { useMemo, useState, type FormEvent } from "react";
import { notifySuccess } from "@/lib/notifications";
import { Check, CirclePlus, CircleSlash, Pencil, Search, Shapes } from "lucide-react";
import { createVehicleGroupSchema, generateVehicleClassificationCode, updateVehicleGroupSchema } from "@/modules/categories/schema";
import { ActiveField, Dialog, Field, FormActions, IconAction, Notice, Pagination, ReadOnlyCode, StatusBadge, SummaryCard, inputClass } from "./catalog-ui";
import { Frame, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCardGroup } from "@/components/reui/stat-card";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { VehicleGroupPageData, VehicleGroupRecord } from "./types";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";

type Props = { initialData: VehicleGroupPageData };
type Editor = { mode: "create" } | { mode: "edit"; group: VehicleGroupRecord };
type StatusChange = { group: VehicleGroupRecord; active: boolean };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function VehicleGroupsManager({ initialData }: Props) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const params = useMemo(() => new URLSearchParams({ search, status, page: String(page) }), [page, search, status]);
  const groupsQuery = useAdminResourceQuery<VehicleGroupPageData>({
    resource: "vehicle-groups", url: `/api/admin/vehicle-groups?${params}`, filters: { search, status, page },
    initialData: search === "" && status === "all" && page === 1 ? initialData : undefined,
  });
  const data = groupsQuery.data ?? initialData;
  const savingMutation = useAdminResourceMutation(["vehicle-groups", "vehicle-categories", "vehicles", "tax-rules", "tax-exemptions", "operations"]);
  const saving = savingMutation.isPending;
  const loading = groupsQuery.isFetching;

  function openCreate() {
    setName(""); setDescription(""); setActive(true); setError(null); setEditor({ mode: "create" });
  }

  function openEdit(group: VehicleGroupRecord) {
    setName(group.name); setDescription(group.description ?? ""); setActive(group.active); setError(null); setEditor({ mode: "edit", group });
  }

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const raw = { name, description, active };
    const validation = editor.mode === "create"
      ? createVehicleGroupSchema.safeParse(raw)
      : updateVehicleGroupSchema.safeParse({ id: editor.group.id, ...raw });
    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? "Check the vehicle group details.");
      return;
    }

    setError(null);
    try {
      await savingMutation.mutateAsync({ url: "/api/admin/vehicle-groups", method: editor.mode === "create" ? "POST" : "PATCH", body: editor.mode === "create" ? validation.data : { id: editor.group.id, ...validation.data } });
      setEditor(null); notifySuccess(editor.mode === "create" ? "Vehicle group created." : "Vehicle group updated.");
      setPage(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The vehicle group could not be saved. Check your connection and try again.");
    }
  }

  async function confirmStatusChange() {
    if (!statusChange) return;
    setError(null);
    try {
      await savingMutation.mutateAsync({ url: "/api/admin/vehicle-groups", method: "PATCH", body: { id: statusChange.group.id, active: statusChange.active } });
      setStatusChange(null); notifySuccess(statusChange.active ? "Vehicle group activated." : "Vehicle group deactivated.");
    } catch (cause) {
      setStatusChange(null); setError(cause instanceof Error ? cause.message : "The vehicle group status could not be changed. Check your connection and try again.");
    }
  }

  const hasFilters = Boolean(search || status !== "all");
  const clearFilters = () => { setSearch(""); setStatus("all"); setPage(1); };

  return (
    <div className="min-w-0 space-y-4">
      <StatCardGroup>
        <SummaryCard icon={Shapes} label="Active groups" value={data.summary.active} tone="green" />
        <SummaryCard icon={CircleSlash} label="Inactive groups" value={data.summary.inactive} tone="slate" />
      </StatCardGroup>
      {(error || groupsQuery.isError) && !editor && !statusChange ? <Notice message={error ?? groupsQuery.error?.message ?? "Vehicle groups could not be loaded."} onDismiss={() => setError(null)} tone="error" /> : null}
      <Frame aria-busy={loading} aria-label="Vehicle groups" className="gap-0" spacing="sm">
        <FrameHeader className="gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-3"><FrameTitle>Vehicle groups</FrameTitle><span className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "group" : "groups"}</span></div>
            <Button onClick={openCreate} size="sm" type="button"><CirclePlus aria-hidden="true" />Add group</Button>
          </div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(16rem,1fr)_14rem]">
            <InputGroup className="h-11 sm:h-10"><InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon><InputGroupInput aria-label="Search vehicle groups by name or code" className="h-full text-base" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search groups or codes" type="search" value={search} /></InputGroup>
            <label><span className="sr-only">Filter vehicle groups by status</span><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} value={status}><NativeSelectOption value="all">All statuses</NativeSelectOption><NativeSelectOption value="active">Active only</NativeSelectOption><NativeSelectOption value="inactive">Inactive only</NativeSelectOption></NativeSelect></label>
          </div>
          {hasFilters ? <Button className="w-fit" onClick={clearFilters} size="sm" type="button" variant="ghost">Clear filters</Button> : null}
        </FrameHeader>
        <FramePanel className="min-w-0 p-0">
          {data.items.length ? <Table className="min-w-[800px]">
            <TableHeader className="bg-muted/60"><TableRow className="border-border/70 hover:bg-transparent"><TableHead className="h-11 px-4">Vehicle group</TableHead><TableHead className="h-11 px-4">Code</TableHead><TableHead className="h-11 px-4">Categories</TableHead><TableHead className="h-11 px-4">Status</TableHead><TableHead className="h-11 px-4">Created</TableHead><TableHead className="h-11 px-4 text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody aria-busy={loading} className={loading ? "opacity-60 transition-opacity" : undefined}>
              {data.items.map((group) => <TableRow className="min-h-16" key={group.id}>
                <TableCell className="px-4 py-3"><div className="flex min-w-0 items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Shapes aria-hidden="true" className="size-4" /></span><span className="min-w-0"><span className="block truncate font-medium">{group.name}</span>{group.description ? <span className="mt-0.5 block max-w-xs truncate text-sm text-muted-foreground">{group.description}</span> : null}</span></div></TableCell>
                <TableCell className="whitespace-nowrap px-4 py-3 font-mono text-sm text-muted-foreground">{group.code}</TableCell>
                <TableCell className="px-4 py-3 tabular-nums">{group.categoryCount}</TableCell>
                <TableCell className="px-4 py-3"><StatusBadge active={group.active} /></TableCell>
                <TableCell className="whitespace-nowrap px-4 py-3 text-sm text-muted-foreground">{formatDate(group.createdAt)}</TableCell>
                <TableCell className="px-4 py-3"><div className="flex items-center justify-end gap-2"><IconAction label={"Edit " + group.name} onClick={() => openEdit(group)}><Pencil aria-hidden="true" /></IconAction><IconAction disabled={saving} label={group.active ? "Deactivate group" : "Activate group"} onClick={() => { setError(null); setStatusChange({ group, active: !group.active }); }} tone={group.active ? "destructive" : "success"}>{group.active ? <CircleSlash aria-hidden="true" /> : <Check aria-hidden="true" />}</IconAction></div></TableCell>
              </TableRow>)}
            </TableBody>
          </Table> : <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-4 text-center"><Shapes aria-hidden="true" className="size-5 text-muted-foreground" /><p className="text-sm font-medium">No vehicle groups found</p><p className="text-sm text-muted-foreground">{hasFilters ? "Adjust the filters to see more groups." : "Add a group to organize vehicle categories."}</p>{hasFilters ? <Button onClick={clearFilters} size="sm" type="button" variant="outline">Clear filters</Button> : null}</div>}
        </FramePanel>
        {data.items.length ? <FrameFooter className="flex-row items-center justify-between gap-3"><p aria-live="polite" className="text-sm text-muted-foreground">Showing {(data.page - 1) * data.pageSize + 1} - {Math.min(data.page * data.pageSize, data.total)} of {data.total}</p><Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} /></FrameFooter> : null}
      </Frame>

      {editor ? <Dialog title={editor.mode === "create" ? "Add vehicle group" : "Edit vehicle group"} description={editor.mode === "create" ? "Create an internal group for related vehicle categories." : "Update " + editor.group.code + ". The code stays fixed after creation."} onClose={() => { if (!saving) setEditor(null); }}>
        <form className="mt-5 space-y-4" onSubmit={(event) => void saveGroup(event)}>
          <Field label="Group name"><input autoFocus className={inputClass} maxLength={120} onChange={(event) => setName(event.target.value)} placeholder="For example, Goods transport" required value={name} /></Field>
          <ReadOnlyCode code={editor.mode === "create" ? generateVehicleClassificationCode(name) : editor.group.code} generated={editor.mode === "create"} />
          <Field label="Description" optional><Textarea className="min-h-20 resize-y px-3 py-2 text-base" maxLength={500} onChange={(event) => setDescription(event.target.value)} placeholder="Add a short note if useful" value={description} /></Field>
          <ActiveField active={active} onChange={setActive} />
          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          <FormActions saving={saving} saveLabel={editor.mode === "create" ? "Create group" : "Save group"} onCancel={() => setEditor(null)} />
        </form>
      </Dialog> : null}

      {statusChange ? <Dialog title={statusChange.active ? "Activate group?" : "Deactivate group?"} description={statusChange.active ? statusChange.group.name + " will be available for category assignment." : statusChange.group.name + " can be deactivated only after all its active categories are deactivated or moved."} onClose={() => { if (!saving) setStatusChange(null); }}>
        {error ? <p className="mt-4 text-sm text-destructive" role="alert">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4"><Button disabled={saving} onClick={() => setStatusChange(null)} size="sm" type="button" variant="outline">Cancel</Button><Button disabled={saving} onClick={() => void confirmStatusChange()} size="sm" type="button" variant={statusChange.active ? "default" : "destructive"}>{saving ? "Saving..." : statusChange.active ? "Activate group" : "Deactivate group"}</Button></div>
      </Dialog> : null}
    </div>
  );
}