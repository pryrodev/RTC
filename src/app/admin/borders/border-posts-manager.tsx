"use client";

import {
  Ban,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  CircleCheck,
  MapPinned,
  Pencil,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
import { Frame, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { notifySuccess } from "@/lib/notifications";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";
import { generateBorderPostCode } from "@/modules/borders/schema";

export type BorderPostRecord = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
};

export type BorderPostPageData = {
  items: BorderPostRecord[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

type BorderPostsManagerProps = { initialData: BorderPostPageData; initialSearch?: string };
type EditorState = { mode: "create" } | { mode: "edit"; borderPost: BorderPostRecord };
type StatusConfirmation = { borderPost: BorderPostRecord; active: boolean };

function formatCreatedAt(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function BorderPostsManager({ initialData, initialSearch = "" }: BorderPostsManagerProps) {
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [statusConfirmation, setStatusConfirmation] = useState<StatusConfirmation | null>(null);
  const [name, setName] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const generatedCode = name.trim().length >= 2 ? generateBorderPostCode(name) : "";
  const params = useMemo(() => new URLSearchParams({ search, status, page: String(page) }), [page, search, status]);
  const listQuery = useAdminResourceQuery<BorderPostPageData>({
    resource: "borders",
    url: `/api/admin/borders?${params}`,
    filters: { search, status, page },
    initialData: search === initialSearch && status === "all" && page === 1 ? initialData : undefined,
  });
  const data = listQuery.data ?? initialData;
  const saveMutation = useAdminResourceMutation(["borders", "operators", "devices"]);
  const isSaving = saveMutation.isPending;
  const isLoading = listQuery.isFetching;
  const pageCount = Math.max(1, data.pageCount);
  const hasFilters = Boolean(search || status !== "all");

  function openCreateDialog() {
    setName("");
    setErrorMessage(null);
    setEditor({ mode: "create" });
  }

  function openEditDialog(borderPost: BorderPostRecord) {
    setName(borderPost.name);
    setErrorMessage(null);
    setEditor({ mode: "edit", borderPost });
  }

  async function saveBorderPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    setErrorMessage(null);

    try {
      await saveMutation.mutateAsync({
        url: "/api/admin/borders",
        method: editor.mode === "create" ? "POST" : "PATCH",
        body: editor.mode === "create" ? { name } : { id: editor.borderPost.id, name },
      });

      setEditor(null);
      notifySuccess(editor.mode === "create" ? "Border post created." : "Border post updated.");
      setPage(1);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The border post could not be saved. Check your connection and try again.");
    }
  }

  async function updateStatus() {
    if (!statusConfirmation) return;
    setErrorMessage(null);

    try {
      await saveMutation.mutateAsync({
        url: "/api/admin/borders",
        method: "PATCH",
        body: { id: statusConfirmation.borderPost.id, active: statusConfirmation.active },
      });

      setStatusConfirmation(null);
      notifySuccess(statusConfirmation.active ? "Border post activated." : "Border post deactivated.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The border post status could not be changed. Check your connection and try again.");
    }
  }

  function clearFilters() {
    setSearch("");
    setStatus("all");
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Manage the border locations used for operator assignments and approved devices.</p>
        <Button className="w-full sm:w-auto" onClick={openCreateDialog} type="button">
          <CirclePlus aria-hidden="true" data-icon="inline-start" />
          Add border post
        </Button>
      </div>

      {(errorMessage || listQuery.isError) && !editor && !statusConfirmation ? (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
          <p>{errorMessage ?? listQuery.error?.message ?? "Border posts could not be loaded."}</p>
          {errorMessage ? <Button aria-label="Dismiss error" onClick={() => setErrorMessage(null)} size="icon-sm" type="button" variant="ghost"><X aria-hidden="true" /></Button> : null}
        </div>
      ) : null}

      <Frame aria-busy={isLoading} aria-label="Border posts" className="gap-0" spacing="sm">
        <FrameHeader className="gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-3">
              <FrameTitle>Border posts</FrameTitle>
              <span className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "location" : "locations"}</span>
            </div>
            {hasFilters ? <Button onClick={clearFilters} size="sm" type="button" variant="ghost">Clear filters</Button> : null}
          </div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(16rem,1fr)_12rem]">
            <label className="min-w-0">
              <span className="sr-only">Search border posts</span>
              <InputGroup className="h-11 sm:h-10">
                <InputGroupAddon>
                  <Search aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  className="h-full text-base"
                  onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  placeholder="Search by name or code"
                  type="search"
                  value={search}
                />
              </InputGroup>
            </label>
            <label>
              <span className="sr-only">Filter by status</span>
              <NativeSelect
                className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4"
                onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }}
                value={status}
              >
                <NativeSelectOption value="all">All statuses</NativeSelectOption>
                <NativeSelectOption value="active">Active</NativeSelectOption>
                <NativeSelectOption value="inactive">Inactive</NativeSelectOption>
              </NativeSelect>
            </label>
          </div>
        </FrameHeader>

        <FramePanel className="min-w-0 p-0">
          {data.items.length ? (
            <Table className="min-w-[720px]">
              <TableHeader className="bg-muted/60">
                  <TableRow className="border-border/70 hover:bg-transparent">
                  <TableHead className="h-11 px-4">Border post</TableHead>
                  <TableHead className="h-11 px-4">Code</TableHead>
                  <TableHead className="h-11 px-4">Created</TableHead>
                  <TableHead className="h-11 px-4">Status</TableHead>
                  <TableHead className="h-11 px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody aria-busy={isLoading} className={isLoading ? "opacity-60 transition-opacity" : undefined}>
                {data.items.map((borderPost) => (
                  <TableRow className="h-[4.5rem]" key={borderPost.id}>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <MapPinned aria-hidden="true" className="size-4" />
                        </span>
                        <span className="font-medium">{borderPost.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 font-mono text-sm text-muted-foreground">{borderPost.code}</TableCell>
                    <TableCell className="px-4 py-3 text-muted-foreground">{formatCreatedAt(borderPost.createdAt)}</TableCell>
                    <TableCell className="px-4 py-3">
                      <Badge className="gap-1.5" radius="full" size="lg" variant={borderPost.active ? "success-light" : "outline"}>
                        <span aria-hidden="true" className={`size-1.5 rounded-full ${borderPost.active ? "bg-success" : "bg-muted-foreground/60"}`} />
                        {borderPost.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <RowActionButton
                          icon={Pencil}
                          label={`Edit ${borderPost.name}`}
                          onClick={() => openEditDialog(borderPost)}
                          tone="edit"
                        />
                        <RowActionButton
                          icon={borderPost.active ? Ban : CircleCheck}
                          label={`${borderPost.active ? "Deactivate" : "Activate"} ${borderPost.name}`}
                          onClick={() => { setErrorMessage(null); setStatusConfirmation({ borderPost, active: !borderPost.active }); }}
                          tone={borderPost.active ? "deactivate" : "activate"}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 py-10 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground"><MapPinned aria-hidden="true" className="size-5" /></span>
              <p className="mt-3 font-medium">{hasFilters ? "No matching border posts" : "No border posts yet"}</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">{hasFilters ? "Try a different search or clear the filters." : "Add a border post to make it available for operator assignments."}</p>
              {hasFilters ? <Button className="mt-4" onClick={clearFilters} size="sm" type="button" variant="outline">Clear filters</Button> : <Button className="mt-4" onClick={openCreateDialog} size="sm" type="button">Add border post</Button>}
            </div>
          )}
        </FramePanel>

        {data.items.length ? (
          <FrameFooter className="flex-row items-center justify-between gap-3">
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {data.total === 0 ? "No results" : `Showing ${(page - 1) * data.pageSize + 1}–${Math.min(page * data.pageSize, data.total)} of ${data.total}`}
            </p>
            <nav aria-label="Border post pages" className="flex items-center gap-1">
              <Button aria-label="Previous page" disabled={page <= 1 || isLoading} onClick={() => setPage((value) => Math.max(1, value - 1))} size="icon-sm" type="button" variant="outline"><ChevronLeft aria-hidden="true" /></Button>
              <span className="min-w-20 px-2 text-center text-sm text-muted-foreground">{page} / {pageCount}</span>
              <Button aria-label="Next page" disabled={page >= pageCount || isLoading} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} size="icon-sm" type="button" variant="outline"><ChevronRight aria-hidden="true" /></Button>
            </nav>
          </FrameFooter>
        ) : null}
      </Frame>

      <Dialog onOpenChange={(open) => { if (!open && !isSaving) { setEditor(null); setErrorMessage(null); } }} open={editor !== null}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg" showCloseButton>
          <DialogHeader className="border-b border-border px-5 py-4 pr-12 sm:px-6">
            <DialogTitle>{editor?.mode === "create" ? "Add border post" : "Edit border post"}</DialogTitle>
            <DialogDescription>The code is generated from the name and stays fixed after creation.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4 p-5 sm:p-6" onSubmit={saveBorderPost}>
            <label className="block space-y-1.5">
              <span className="font-medium">Border post name</span>
              <Input
                autoFocus
                className="h-11 text-base"
                maxLength={120}
                minLength={2}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter the location name"
                required
                value={name}
              />
            </label>
            <div className="space-y-2">
              <span className="block font-medium">Border code</span>
              <output aria-live="polite" className="flex min-h-11 items-center rounded-lg border border-border bg-muted/50 px-3 font-mono text-sm text-muted-foreground">
                {editor?.mode === "edit" ? editor.borderPost.code : generatedCode || "Enter a name to generate the code"}
              </output>
              <p className="text-sm text-muted-foreground">{editor?.mode === "create" ? "A suffix is added if this code already exists." : "Codes stay fixed because assignments refer to this location."}</p>
            </div>
            {errorMessage ? <p className="text-sm text-destructive" role="alert">{errorMessage}</p> : null}
            <DialogFooter className="-mx-5 -mb-5 flex-row justify-end sm:-mx-6 sm:-mb-6">
              <Button disabled={isSaving} onClick={() => { setEditor(null); setErrorMessage(null); }} size="sm" type="button" variant="outline">Cancel</Button>
              <Button disabled={isSaving} size="sm" type="submit">{isSaving ? "Saving…" : editor?.mode === "create" ? "Create border post" : "Save changes"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={(open) => { if (!open && !isSaving) { setStatusConfirmation(null); setErrorMessage(null); } }} open={statusConfirmation !== null}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md" showCloseButton>
          <DialogHeader className="border-b border-border px-5 py-4 pr-12 sm:px-6">
            <DialogTitle>{statusConfirmation?.active ? "Activate border post?" : "Deactivate border post?"}</DialogTitle>
            <DialogDescription>
              {statusConfirmation?.active
                ? `${statusConfirmation.borderPost.name} will be available for operator assignments.`
                : `${statusConfirmation?.borderPost.name} will no longer be available for new operator assignments. Existing records remain saved.`}
            </DialogDescription>
          </DialogHeader>
          {errorMessage ? <p className="px-5 pt-4 text-sm text-destructive" role="alert">{errorMessage}</p> : null}
          <DialogFooter className="flex-row justify-end pb-6">
            <div className="ml-auto flex w-fit flex-none gap-2 px-2">
              <Button className="w-auto flex-none" disabled={isSaving} onClick={() => { setStatusConfirmation(null); setErrorMessage(null); }} size="sm" type="button" variant="outline">Cancel</Button>
              <Button
                className={`w-auto flex-none ${statusConfirmation?.active ? "bg-success text-success-foreground hover:bg-success/90" : "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90"}`}
                disabled={isSaving}
                onClick={updateStatus}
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
