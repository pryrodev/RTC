"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import DeviceActivationForm from "./device-activation-form";
import OperatorDeviceSessionRefresh from "./operator-device-session-refresh";
import OperatorFooter from "./operator-footer";
import OperatorHeader from "./operator-header";
import { getPageTitle } from "./operator-navigation";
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
  const { isSigningOut, signOut } = useOperatorSignOut();
  const hasAuthorizedDevice = Boolean(borderName && deviceLabel);

  return (
    <>
      <OperatorDeviceSessionRefresh enabled={hasAuthorizedDevice} />
      <div className="min-h-dvh bg-[#f4f7fa] text-slate-900">
        <OperatorMobileNavigation open={mobileOpen} onOpenChange={setMobileOpen} pathname={pathname} />
        <div className="flex min-h-dvh">
          <OperatorSidebar
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((value) => !value)}
            pathname={pathname}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <OperatorHeader
              pageTitle={getPageTitle(pathname)}
              user={user}
              hasAuthorizedDevice={hasAuthorizedDevice}
              isSigningOut={isSigningOut}
              onOpenNavigation={() => setMobileOpen(true)}
              onSignOut={() => void signOut()}
            />
            <main className="flex w-full flex-1 flex-col px-4 py-4">
              {hasAuthorizedDevice ? children : <DeviceActivationForm twoFactorEnabled={twoFactorEnabled} />}
            </main>
            <OperatorFooter borderName={borderName} />
          </div>
        </div>
      </div>
    </>
  );
}
