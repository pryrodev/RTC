"use client";

import { useCallback, useEffect, useRef } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReceiptPrintButton() {
  const printRequested = useRef(false);
  const printReceipt = useCallback(() => {
    const images = Array.from(document.querySelectorAll<HTMLImageElement>(".rtc-receipt img"));
    void Promise.all([
      document.fonts.ready,
      ...images.map((image) => image.decode().catch(() => undefined)),
    ]).then(() => window.print());
  }, []);

  useEffect(() => {
    if (printRequested.current) return;
    printRequested.current = true;

    const setReceiptPageSize = () => {
      const receipt = document.querySelector<HTMLElement>(".rtc-receipt");
      if (!receipt) return;

      // Chrome otherwise uses the printer's maximum roll length, leaving a long
      // blank tail after short receipts. Measure the print-styled content before
      // the browser opens its print dialog and request a matching custom page.
      const heightMm = Math.ceil((receipt.getBoundingClientRect().height * 25.4) / 96 + 4);
      let pageStyle = document.getElementById("rtc-receipt-page-size") as HTMLStyleElement | null;
      if (!pageStyle) {
        pageStyle = document.createElement("style");
        pageStyle.id = "rtc-receipt-page-size";
        document.head.append(pageStyle);
      }
      pageStyle.textContent = `@page{size:58mm ${heightMm}mm;margin:0}`;
    };

    window.addEventListener("beforeprint", setReceiptPageSize);
    printReceipt();
    return () => window.removeEventListener("beforeprint", setReceiptPageSize);
  }, [printReceipt]);

  return <Button className="rtc-receipt__print" onClick={printReceipt} size="sm" type="button"><Printer aria-hidden="true" />Print / save as PDF</Button>;
}
