"use client";

import { useState, type ReactNode } from "react";
import { Menu as AccountMenu } from "@base-ui/react/menu";
import { LogOut, PanelLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";

export type WorkspaceHeaderUser = { name: string; email: string };

function getInitials(name: string) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
  return initials || "RTC";
}

export default function WorkspaceHeader({
  pageTitle,
  pageDescription,
  user,
  status,
  actions,
  onToggleNavigation,
}: {
  pageTitle: string;
  pageDescription?: string;
  user: WorkspaceHeaderUser;
  status?: ReactNode;
  actions?: ReactNode;
  onToggleNavigation: () => void;
}) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut() {
    setIsSigningOut(true);
    const result = await authClient.signOut();
    if (!result.error) {
      router.replace("/login");
      router.refresh();
      return;
    }
    setIsSigningOut(false);
  }

  return (
    <header className={`sticky top-0 z-30 flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur sm:gap-4 sm:px-6 lg:px-8 ${pageDescription ? "min-h-10 py-1.5 sm:min-h-[72px] sm:py-2" : "h-10 sm:h-[72px]"}`}>
      <div className="flex min-w-0 items-center gap-3">
        <Button aria-label="Toggle navigation" className="shrink-0" onClick={onToggleNavigation} size="icon-lg" title="Toggle navigation" type="button" variant="ghost"><PanelLeft aria-hidden="true" /></Button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-slate-900 sm:mt-0.5">{pageTitle}</h1>
          {pageDescription ? <p className="truncate text-xs text-slate-500">{pageDescription}</p> : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        {status}
        {actions}
        {(status || actions) ? <div className="hidden h-8 w-px bg-slate-200 sm:block" /> : null}
        <AccountMenu.Root>
          <AccountMenu.Trigger aria-label={`Open account menu for ${user.name}`} className="flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground ring-1 ring-inset ring-ring/15">{getInitials(user.name)}</span>
          </AccountMenu.Trigger>
          <AccountMenu.Portal>
            <AccountMenu.Positioner align="end" className="z-[100]" sideOffset={8}>
              <AccountMenu.Popup className="relative z-[100] min-w-56 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none">
                <div className="px-2.5 py-2"><p className="truncate text-sm font-medium text-foreground">{user.name}</p><p className="truncate text-xs text-muted-foreground">{user.email}</p></div>
                <AccountMenu.Separator className="my-1 h-px bg-border" />
                <AccountMenu.Item className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm font-medium text-destructive outline-none transition-colors hover:bg-destructive/10 data-highlighted:bg-destructive/10 focus-visible:bg-destructive/10 disabled:pointer-events-none disabled:opacity-60" disabled={isSigningOut} closeOnClick={false} onClick={() => void signOut()}>
                  <LogOut aria-hidden="true" className="size-4" />{isSigningOut ? "Signing out…" : "Sign out"}
                </AccountMenu.Item>
              </AccountMenu.Popup>
            </AccountMenu.Positioner>
          </AccountMenu.Portal>
        </AccountMenu.Root>
      </div>
    </header>
  );
}
