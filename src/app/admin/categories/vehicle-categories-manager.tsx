"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { notifySuccess } from "@/lib/notifications";
import { Bike, BusFront, CarFront, Check, CircleHelp, CirclePlus, CircleSlash, Construction, Pencil, Search, Shapes, Tags, Tractor, Truck, type LucideIcon } from "lucide-react";
import { createVehicleCategorySchema, generateVehicleClassificationCode, updateVehicleCategorySchema } from "@/modules/categories/schema";
import VehicleGroupsManager from "./vehicle-groups-manager";
import { ActiveField, Dialog, Field, FormActions, IconAction, Notice, Pagination, ReadOnlyCode, StatusBadge, SummaryCard, inputClass } from "./catalog-ui";
import type { VehicleCategoryPageData, VehicleCategoryRecord, VehicleGroupPageData } from "./types";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";
import { Frame, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCardGroup } from "@/components/reui/stat-card";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

type Props = { initialData: VehicleCategoryPageData; initialGroups: VehicleGroupPageData };
type Tab = "categories" | "groups";
type Editor = { mode: "create" } | { mode: "edit"; category: VehicleCategoryRecord };
type StatusChange = { category: VehicleCategoryRecord; active: boolean };

const categoryIcons: Record<string, LucideIcon> = {
  MOTO: Bike,
  CAR: CarFront,
  SUV: CarFront,
  PICKUP: Truck,
  MICROBUS: BusFront,
  MINIBUS: BusFront,
  BUS: BusFront,
  RIGID_TRUCK: Truck,
  SEMI_TRAILER: Truck,
  FULL_TRAILER: Truck,
  TRACTOR: Tractor,
  SPECIAL: Construction,
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function VehicleCategoriesManager({ initialData, initialGroups }: Props) {
  const [tab, setTab] = useState<Tab>("categories");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [groupId, setGroupId] = useState("");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formGroupId, setFormGroupId] = useState("");
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const params = useMemo(() => {
    const query = new URLSearchParams({ search, status, page: String(page) });
    if (groupId) query.set("groupId", groupId);
    return query;
  }, [groupId, page, search, status]);
  const categoriesQuery = useAdminResourceQuery<VehicleCategoryPageData>({
    resource: "vehicle-categories", url: `/api/admin/categories?${params}`, filters: { search, status, groupId, page },
    initialData: search === "" && status === "all" && !groupId && page === 1 ? initialData : undefined,
  });
  const data = categoriesQuery.data ?? initialData;
  const savingMutation = useAdminResourceMutation(["vehicle-categories", "vehicle-groups", "vehicles", "tax-rules", "tax-exemptions", "operations"]);
  const saving = savingMutation.isPending;
  const loading = categoriesQuery.isFetching;

  function openCreate() {
    setName(""); setDescription(""); setFormGroupId(data.groups.find((group) => group.active)?.id ?? "");
    setActive(true); setError(null); setEditor({ mode: "create" });
  }

  function openEdit(category: VehicleCategoryRecord) {
    setName(category.name); setDescription(category.description ?? "");
    setFormGroupId(category.groupId); setActive(category.active); setError(null); setEditor({ mode: "edit", category });
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const raw = { name, groupId: formGroupId, description, active };
    const validation = editor.mode === "create"
      ? createVehicleCategorySchema.safeParse(raw)
      : updateVehicleCategorySchema.safeParse({ id: editor.category.id, ...raw });
    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? "Check the category details.");
      return;
    }
    const selectedGroup = data.groups.find((group) => group.id === formGroupId);
    if (active && !selectedGroup?.active) {
      setError("An active category must belong to an active vehicle group.");
      return;
    }

    setError(null);
    try {
      await savingMutation.mutateAsync({ url: "/api/admin/categories", method: editor.mode === "create" ? "POST" : "PATCH", body: editor.mode === "create" ? validation.data : { id: editor.category.id, ...validation.data } });
      setEditor(null); notifySuccess(editor.mode === "create" ? "Vehicle category created." : "Vehicle category updated.");
      setPage(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The category could not be saved. Check your connection and try again.");
    }
  }

  async function confirmStatusChange() {
    if (!statusChange) return;
    setError(null);
    try {
      const input = updateVehicleCategorySchema.safeParse({ id: statusChange.category.id, active: statusChange.active });
      if (!input.success) { setError(input.error.issues[0]?.message ?? "Invalid category status."); return; }
      await savingMutation.mutateAsync({ url: "/api/admin/categories", method: "PATCH", body: input.data });
      setStatusChange(null); notifySuccess(statusChange.active ? "Vehicle category activated." : "Vehicle category deactivated.");
    } catch (cause) {
      setStatusChange(null); setError(cause instanceof Error ? cause.message : "The category status could not be changed. Check your connection and try again.");
    }
  }

  function switchTab(nextTab: Tab) {
    setTab(nextTab);
    setError(null);
  }

  const hasFilters = Boolean(search || groupId || status !== "all");
  const clearFilters = () => { setSearch(""); setGroupId(""); setStatus("all"); setPage(1); };

  return (
    <div className="min-w-0 space-y-5">
      <Tabs.Root className="flex min-w-0 flex-col gap-5" onValueChange={(value) => switchTab(value as Tab)} value={tab}>
        <Tabs.List aria-label="Vehicle classification sections" className="flex w-full gap-1 border-b border-border sm:w-fit">
          <Tabs.Tab className="inline-flex min-h-11 flex-1 items-center justify-center border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[active]:border-primary data-[active]:text-foreground sm:flex-none" value="categories"><Tags aria-hidden="true" className="mr-2 size-4" />Categories</Tabs.Tab>
          <Tabs.Tab className="inline-flex min-h-11 flex-1 items-center justify-center border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[active]:border-primary data-[active]:text-foreground sm:flex-none" value="groups"><Shapes aria-hidden="true" className="mr-2 size-4" />Vehicle groups</Tabs.Tab>
        </Tabs.List>

      <Tabs.Panel className="min-w-0" keepMounted value="categories">
        <StatCardGroup>
          <SummaryCard icon={Tags} label="Active categories" value={data.summary.active} tone="green" />
          <SummaryCard icon={CircleSlash} label="Inactive categories" value={data.summary.inactive} tone="slate" />
        </StatCardGroup>
        {(error || categoriesQuery.isError) && !editor && !statusChange ? <Notice message={error ?? categoriesQuery.error?.message ?? "Categories could not be loaded."} onDismiss={() => setError(null)} tone="error" /> : null}
        <Frame aria-busy={loading} aria-label="Vehicle categories" className="gap-0" spacing="sm">
          <FrameHeader className="gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-baseline gap-3"><FrameTitle>Vehicle categories</FrameTitle><span className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "category" : "categories"}</span></div>
              <Button disabled={!data.groups.some((group) => group.active)} onClick={openCreate} size="sm" type="button"><CirclePlus aria-hidden="true" />Add category</Button>
            </div>
            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(16rem,1fr)_14rem_13rem]">
              <InputGroup className="h-11 sm:h-10"><InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon><InputGroupInput aria-label="Search category name or code" className="h-full text-base" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search categories or codes" type="search" value={search} /></InputGroup>
              <label><span className="sr-only">Filter categories by vehicle group</span><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setGroupId(event.target.value); setPage(1); }} value={groupId}><NativeSelectOption value="">All vehicle groups</NativeSelectOption>{data.groups.map((group) => <NativeSelectOption key={group.id} value={group.id}>{group.name}{group.active ? "" : " - inactive"}</NativeSelectOption>)}</NativeSelect></label>
              <label><span className="sr-only">Filter category status</span><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} value={status}><NativeSelectOption value="all">All statuses</NativeSelectOption><NativeSelectOption value="active">Active only</NativeSelectOption><NativeSelectOption value="inactive">Inactive only</NativeSelectOption></NativeSelect></label>
            </div>
            {hasFilters ? <Button className="w-fit" onClick={clearFilters} size="sm" type="button" variant="ghost">Clear filters</Button> : null}
          </FrameHeader>
          <FramePanel className="min-w-0 p-0">
            {data.items.length ? <Table className="min-w-[900px]">
              <TableHeader className="bg-muted/60"><TableRow className="border-border/70 hover:bg-transparent"><TableHead className="h-11 px-4">Category</TableHead><TableHead className="h-11 px-4">Code</TableHead><TableHead className="h-11 px-4">Vehicle group</TableHead><TableHead className="h-11 px-4">Status</TableHead><TableHead className="h-11 px-4">Created</TableHead><TableHead className="h-11 px-4 text-right">Actions</TableHead></TableRow></TableHeader>
              <TableBody aria-busy={loading} className={loading ? "opacity-60 transition-opacity" : undefined}>
                {data.items.map((category) => { const Icon = categoryIcons[category.code] ?? CircleHelp; return <TableRow className="min-h-16" key={category.id}>
                  <TableCell className="px-4 py-3"><div className="flex min-w-0 items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-4" /></span><span className="min-w-0"><span className="block truncate font-medium">{category.name}</span>{category.description ? <span className="mt-0.5 block max-w-xs truncate text-sm text-muted-foreground">{category.description}</span> : null}</span></div></TableCell>
                  <TableCell className="whitespace-nowrap px-4 py-3 font-mono text-sm text-muted-foreground">{category.code}</TableCell>
                  <TableCell className="px-4 py-3"><span className="block font-medium">{category.group.name}</span><span className="mt-0.5 block text-sm text-muted-foreground">{category.group.code}{category.group.active ? "" : " - inactive group"}</span></TableCell>
                  <TableCell className="px-4 py-3"><StatusBadge active={category.active} /></TableCell>
                  <TableCell className="whitespace-nowrap px-4 py-3 text-sm text-muted-foreground">{formatDate(category.createdAt)}</TableCell>
                  <TableCell className="px-4 py-3"><div className="flex items-center justify-end gap-2"><IconAction label={"Edit " + category.name} onClick={() => openEdit(category)}><Pencil aria-hidden="true" /></IconAction><IconAction disabled={saving} label={category.active ? "Deactivate category" : "Activate category"} onClick={() => { setError(null); setStatusChange({ category, active: !category.active }); }} tone={category.active ? "destructive" : "success"}>{category.active ? <CircleSlash aria-hidden="true" /> : <Check aria-hidden="true" />}</IconAction></div></TableCell>
                </TableRow>; })}
              </TableBody>
            </Table> : <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-4 text-center"><Tags aria-hidden="true" className="size-5 text-muted-foreground" /><p className="text-sm font-medium">No vehicle categories found</p><p className="text-sm text-muted-foreground">{hasFilters ? "Adjust the filters to see more categories." : "Add a category to organize vehicle classifications."}</p>{hasFilters ? <Button onClick={clearFilters} size="sm" type="button" variant="outline">Clear filters</Button> : null}</div>}
          </FramePanel>
          {data.items.length ? <FrameFooter className="flex-row items-center justify-between gap-3"><p aria-live="polite" className="text-sm text-muted-foreground">Showing {(data.page - 1) * data.pageSize + 1} - {Math.min(data.page * data.pageSize, data.total)} of {data.total}</p><Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} /></FrameFooter> : null}
        </Frame>
      </Tabs.Panel>

      <Tabs.Panel className="min-w-0" keepMounted value="groups"><VehicleGroupsManager initialData={initialGroups} /></Tabs.Panel>
      </Tabs.Root>

      {editor ? <Dialog title={editor.mode === "create" ? "Add vehicle category" : "Edit vehicle category"} description={editor.mode === "create" ? "Create an internal vehicle class. Tax rules are managed separately." : "Update " + editor.category.code + ". The code stays fixed after creation."} onClose={() => { if (!saving) setEditor(null); }}>
        <form className="mt-5 space-y-4" onSubmit={(event) => void saveCategory(event)}>
          <Field label="Category name"><input autoFocus className={inputClass} maxLength={120} onChange={(event) => setName(event.target.value)} placeholder="For example, Rigid truck" required value={name} /></Field>
          <ReadOnlyCode code={editor.mode === "create" ? generateVehicleClassificationCode(name) : editor.category.code} generated={editor.mode === "create"} />
          <Field label="Vehicle group"><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => setFormGroupId(event.target.value)} required value={formGroupId}><NativeSelectOption disabled value="">Choose a vehicle group</NativeSelectOption>{data.groups.filter((group) => group.active || (!active && group.id === formGroupId)).map((group) => <NativeSelectOption key={group.id} value={group.id}>{group.name} ({group.code})</NativeSelectOption>)}</NativeSelect></Field>
          <Field label="Description" optional><Textarea className="min-h-20 resize-y px-3 py-2 text-base" maxLength={500} onChange={(event) => setDescription(event.target.value)} placeholder="Add a short note if useful" value={description} /></Field>
          <ActiveField active={active} onChange={setActive} />
          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          <FormActions saving={saving} saveLabel={editor.mode === "create" ? "Create category" : "Save category"} onCancel={() => setEditor(null)} />
        </form>
      </Dialog> : null}

      {statusChange ? <Dialog title={statusChange.active ? "Activate category?" : "Deactivate category?"} description={statusChange.active ? statusChange.category.name + " will be available for new vehicle records." : statusChange.category.name + " will no longer be available for new vehicle records. Existing history is retained."} onClose={() => { if (!saving) setStatusChange(null); }}>
        {error ? <p className="mt-4 text-sm text-destructive" role="alert">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4"><Button disabled={saving} onClick={() => setStatusChange(null)} size="sm" type="button" variant="outline">Cancel</Button><Button disabled={saving} onClick={() => void confirmStatusChange()} size="sm" type="button" variant={statusChange.active ? "default" : "destructive"}>{saving ? "Saving..." : statusChange.active ? "Activate category" : "Deactivate category"}</Button></div>
      </Dialog> : null}
    </div>
  );
}
