"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, Banknote, CarFront, LoaderCircle, MapPinned, Search, Smartphone, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAdminGlobalSearch } from "@/features/admin/global-search/hooks/use-admin-global-search";
import type { AdminGlobalSearchResponse, AdminSearchResult } from "@/modules/search/types";

const groups = [
  { key: "vehicles", label: "Vehicles", icon: CarFront },
  { key: "operations", label: "Operations", icon: Activity },
  { key: "payments", label: "Payments & receipts", icon: Banknote },
  { key: "borders", label: "Border posts", icon: MapPinned },
  { key: "staff", label: "Operators", icon: Users },
  { key: "devices", label: "Devices", icon: Smartphone },
] as const;

export default function AdminGlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const search = useAdminGlobalSearch(debouncedQuery, open);
  const normalizedQuery = query.trim();
  const isDebouncing = normalizedQuery.length >= 2 && normalizedQuery !== debouncedQuery;

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuery("");
        setDebouncedQuery("");
        setOpen(true);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    const nextQuery = open && normalizedQuery.length >= 2 ? normalizedQuery : "";
    const timeout = window.setTimeout(() => setDebouncedQuery(nextQuery), nextQuery ? 200 : 0);
    return () => window.clearTimeout(timeout);
  }, [open, normalizedQuery]);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
      setDebouncedQuery("");
    }
  }

  function openResult(href: string) {
    handleOpenChange(false);
    router.push(href);
  }

  const results: AdminGlobalSearchResponse | undefined = search.data;
  const isSearching = isDebouncing || search.isFetching;
  const hasResults = groups.some((group) => (results?.[group.key].length ?? 0) > 0);

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogTrigger render={<Button aria-label="Search admin records" size="icon-lg" title="Search admin records · Ctrl K" type="button" variant="ghost" />}>
        <Search aria-hidden="true" />
      </DialogTrigger>
      <DialogContent className="top-[20vh] max-h-[78dvh] gap-0 overflow-hidden p-0 sm:top-[15vh] sm:max-w-2xl" showCloseButton={false}>
        <DialogTitle className="sr-only">Search admin records</DialogTitle>
        <DialogDescription className="sr-only">Search authorized vehicle, operation, payment, border, operator, and device records.</DialogDescription>
        <Command shouldFilter={false}>
          <CommandInput aria-label="Search admin records" autoComplete="off" autoFocus maxLength={64} onValueChange={setQuery} placeholder="Search plates, references, receipts, people or devices…" value={query} />
          <CommandList>
            {normalizedQuery.length < 2 ? <CommandEmpty>Enter at least 2 characters to search.</CommandEmpty> : isSearching ? (
              <CommandItem disabled value="searching"><LoaderCircle aria-hidden="true" className="animate-spin text-muted-foreground" />Searching authorized records…</CommandItem>
            ) : search.isError ? <CommandEmpty>Search could not be completed.</CommandEmpty> : (
              <>
                {groups.map((group) => {
                  const rows: AdminSearchResult[] = results?.[group.key] ?? [];
                  const Icon = group.icon;
                  if (!rows.length) return null;
                  return <CommandGroup heading={group.label} key={group.key}>{rows.map((item) => (
                    <CommandItem key={`${group.key}-${item.id}`} onSelect={() => openResult(item.href)} value={`${group.label} ${item.title} ${item.detail}`}>
                      <Icon aria-hidden="true" className="text-muted-foreground" />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-medium">{item.title}</span>
                        <span className="truncate text-xs text-muted-foreground">{item.detail}</span>
                      </span>
                      <ArrowRight aria-hidden="true" className="text-muted-foreground" />
                    </CommandItem>
                  ))}</CommandGroup>;
                })}
                {!hasResults ? <CommandEmpty>No matching records.</CommandEmpty> : null}
              </>
            )}
          </CommandList>
          {search.isError ? <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5" role="alert"><p className="text-xs text-destructive">Search is temporarily unavailable.</p><Button onClick={() => void search.refetch()} size="sm" type="button" variant="outline">Try again</Button></div> : null}
          <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-xs text-muted-foreground">
            <span>Results follow Central Admin access.</span>
            <span aria-label="Use arrow keys to move, Enter to open, Escape to close" className="hidden sm:inline">↑↓ move · Enter open · Esc close</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
