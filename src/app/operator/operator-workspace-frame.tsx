"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import DeviceActivationForm from "./device-activation-form";
import OperatorDeviceSessionRefresh from "./operator-device-session-refresh";
import OperatorFooter from "./operator-footer";
import OperatorHeader from "./operator-header";
import { getPageTitle } from "./operator-navigation";
import { OperatorPageHeadingProvider, type OperatorPageHeading } from "./operator-page-heading";
import { OperatorMobileNavigation, OperatorSidebar } from "./operator-sidebar";
import type { OperatorShellProps } from "./operator-shell-types";
import { useOperatorSignOut } from "./use-operator-sign-out";

type OperatorWorkspaceFrameProps = Pick<OperatorShellProps, "children" | "user" | "borderName" | "deviceLabel" | "twoFactorEnabled">;

export default function OperatorWorkspaceFrame({
  children,
  user,
  borderName,
  deviceLabel,
  twoFactorEnabled,
}: OperatorWorkspaceFrameProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pageHeading, setPageHeading] = useState<OperatorPageHeading>(null);
  const { isSigningOut, signOut } = useOperatorSignOut();
  const hasAuthorizedDevice = Boolean(borderName && deviceLabel);

  function toggleNavigation() {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setCollapsed((value) => !value);
      return;
    }
    setMobileOpen(true);
  }

  return (
    <>
      <OperatorDeviceSessionRefresh enabled={hasAuthorizedDevice} />
      <OperatorPageHeadingProvider onChange={setPageHeading}>
        <div className="min-h-dvh bg-white text-slate-900">
          <OperatorMobileNavigation open={mobileOpen} onOpenChange={setMobileOpen} pathname={pathname} />
          <div className="flex min-h-dvh">
            <OperatorSidebar
              collapsed={collapsed}
              pathname={pathname}
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <OperatorHeader
                pageTitle={pageHeading?.title ?? getPageTitle(pathname)}
                pageDescription={pageHeading?.description}
                user={user}
                hasAuthorizedDevice={hasAuthorizedDevice}
                isSigningOut={isSigningOut}
                onToggleNavigation={toggleNavigation}
                onSignOut={() => void signOut()}
              />
              <main className="flex w-full flex-1 flex-col py-4 px-6">
                {hasAuthorizedDevice ? children : <DeviceActivationForm twoFactorEnabled={twoFactorEnabled} />}
              </main>
              <OperatorFooter borderName={borderName} />
            </div>
          </div>
        </div>
      </OperatorPageHeadingProvider>
    </>
  );
}
