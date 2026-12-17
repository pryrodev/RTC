"use client";

import { useEffect, useRef } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReceiptPrintButton() {
  const printRequested = useRef(false);

  useEffect(() => {
    if (printRequested.current) return;
    printRequested.current = true;
    void document.fonts.ready.then(() => window.setTimeout(() => window.print(), 120));
  }, []);

  return <Button className="rtc-receipt__print" onClick={() => window.print()} size="sm" type="button"><Printer aria-hidden="true" />Print / save as PDF</Button>;
}
