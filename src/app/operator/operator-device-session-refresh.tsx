"use client";

import { useEffect } from "react";
import { useRefreshDeviceSession } from "@/features/operator/device-session/hooks/use-refresh-device-session";

export default function OperatorDeviceSessionRefresh({ enabled }: { enabled: boolean }) {
  const { mutate: refreshDeviceSession } = useRefreshDeviceSession();

  useEffect(() => {
    if (enabled) refreshDeviceSession();
  }, [enabled, refreshDeviceSession]);

  return null;
}
