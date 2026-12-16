"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CarFront, History, LoaderCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useOperatorGlobalSearch } from "@/features/operator/global-search/hooks/use-operator-global-search";
import type { OperatorGlobalSearchResponse } from "@/modules/search/types";

function readableStatus(value: string) {
  return value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function OperatorGlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const search = useOperatorGlobalSearch(debouncedQuery, open);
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

  function navigateToResult(href: string) {
    handleOpenChange(false);
    router.push(href);
  }

  const results: OperatorGlobalSearchResponse | undefined = search.data;
  const isSearching = isDebouncing || search.isFetching;

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogTrigger
        render={
          <Button aria-label="Search vehicles and operations" size="icon-lg" title="Search vehicles and operations" type="button" variant="ghost" />
        }
      >
        <Search aria-hidden="true" />
      </DialogTrigger>
      <DialogContent className="top-[20vh] max-h-[78dvh] gap-0 overflow-hidden p-0 sm:top-[15vh] sm:max-w-xl" showCloseButton={false}>
        <DialogTitle className="sr-only">Global search</DialogTitle>
        <DialogDescription className="sr-only">Search authorized vehicle records and your operations.</DialogDescription>
        <Command shouldFilter={false}>
          <CommandInput
            aria-label="Search vehicles and operations"
            autoComplete="off"
            autoFocus
            maxLength={64}
            onValueChange={setQuery}
            placeholder="Search plates or operation references…"
            value={query}
          />
          <CommandList>
            {normalizedQuery.length < 2 ? (
              <CommandEmpty>Enter at least 2 characters to search.</CommandEmpty>
            ) : isSearching ? (
              <CommandItem disabled value="searching">
                <LoaderCircle aria-hidden="true" className="animate-spin text-muted-foreground" />
                Searching authorized records…
              </CommandItem>
            ) : search.isError ? (
              <CommandEmpty>Search could not be completed.</CommandEmpty>
            ) : (
              <>
                {results?.vehicles.length ? (
                  <CommandGroup heading="Vehicles">
                    {results.vehicles.map((vehicle) => (
                      <CommandItem
                        key={`vehicle-${vehicle.id}`}
                        onSelect={() => navigateToResult(`/operator/vehicles?search=${encodeURIComponent(vehicle.normalizedPlate)}`)}
                        value={`vehicle ${vehicle.normalizedPlate} ${vehicle.issuingCountry} ${vehicle.groupName} ${vehicle.categoryName}`}
                      >
                        <CarFront aria-hidden="true" className="text-primary" />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="font-mono font-semibold tracking-wide">{vehicle.normalizedPlate}<span className="ml-2 font-sans text-xs font-medium text-muted-foreground">{vehicle.issuingCountry}</span></span>
                          <span className="truncate text-xs text-muted-foreground">{vehicle.groupName} · {vehicle.categoryName}</span>
                        </span>
                        <ArrowRight aria-hidden="true" className="text-muted-foreground" />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null}
                {results?.operations.length ? (
                  <CommandGroup heading="Your operations">
                    {results.operations.map((operation) => (
                      <CommandItem
                        key={`operation-${operation.id}`}
                        onSelect={() => navigateToResult(`/operator/history?search=${encodeURIComponent(operation.reference)}`)}
                        value={`operation ${operation.reference} ${operation.vehicle.normalizedPlate} ${operation.vehicle.issuingCountry} ${operation.movementDirection} ${operation.status}`}
                      >
                        <History aria-hidden="true" className="text-muted-foreground" />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="font-medium">{operation.reference}<span className="ml-2 font-mono text-xs text-muted-foreground">{operation.vehicle.normalizedPlate} · {operation.vehicle.issuingCountry}</span></span>
                          <span className="text-xs text-muted-foreground">{readableStatus(operation.movementDirection)} · {readableStatus(operation.status)}</span>
                        </span>
                        <ArrowRight aria-hidden="true" className="text-muted-foreground" />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null}
                <CommandEmpty>No matching vehicles or operations.</CommandEmpty>
              </>
            )}
          </CommandList>
          {search.isError ? (
            <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5" role="alert">
              <p className="text-xs text-destructive">Search is temporarily unavailable.</p>
              <Button onClick={() => void search.refetch()} size="sm" type="button" variant="outline">Try again</Button>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-xs text-muted-foreground">
            <span>Results follow your operator access.</span>
            <span aria-label="Use arrow keys to move, Enter to open, Escape to close" className="hidden sm:inline">↑↓ move · Enter open · Esc close</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
