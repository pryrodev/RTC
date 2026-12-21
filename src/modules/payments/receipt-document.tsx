import "server-only";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { ReceiptPrintButton } from "@/components/payments/receipt-print-button";

export type ReceiptDocumentInput = {
  receiptNumber: string;
  issuedAt: string;
  paymentReference: string;
  vehiclePlate: string;
  borderPost: string;
  taxTypes: string;
  amount: string;
  currency: string;
  method: string;
  verificationUrl: string;
};

function formatReceiptDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-RW", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(date);
}

export function PaymentReceiptDocument({ receipt }: { receipt: ReceiptDocumentInput }) {
  const fields = [
    ["Receipt number", receipt.receiptNumber],
    ["Verified payment date", formatReceiptDate(receipt.issuedAt)],
    ["Payment reference", receipt.paymentReference],
    ["Vehicle registration", receipt.vehiclePlate],
    ["Border post", receipt.borderPost],
    ["Tax type", receipt.taxTypes],
    ["Amount received", `${receipt.amount} ${receipt.currency}`],
    ["Payment method", receipt.method],
  ] as const;

  return <>
    <style>{`
      .rtc-receipt{width:min(calc(100% - 32px),820px);margin:40px auto;padding:36px;background:#fff;border:1px solid #dbe3ed;border-radius:12px;box-shadow:0 2px 8px #0f172a0d;color:#172b45;font:15px/1.5 var(--font-exo),Arial,sans-serif}
      .rtc-receipt__header{position:relative;display:flex;align-items:center;justify-content:center;gap:16px;padding-bottom:22px;border-bottom:1px solid #dbe3ed}
      .rtc-receipt__brand{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;font-size:13px;font-weight:700;letter-spacing:.12em}
      .rtc-receipt__brand img{display:block;width:80px;height:80px;object-fit:contain}
      .rtc-receipt__kind{position:absolute;top:50%;right:0;transform:translateY(-50%);color:#64748b;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase}
      .rtc-receipt__title{margin:24px 0 4px;font-size:24px;line-height:1.25;letter-spacing:-.02em}
      .rtc-receipt__subtitle{margin:0;color:#64748b;font-size:14px}
      .rtc-receipt__fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:22px 0 0;border-top:1px solid #e2e8f0}
      .rtc-receipt__field{min-width:0;padding:14px 12px 12px 0;border-bottom:1px solid #e2e8f0}
      .rtc-receipt__field dt{color:#64748b;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
      .rtc-receipt__field dd{margin:4px 0 0;overflow-wrap:anywhere;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
      .rtc-receipt__verification{display:flex;flex-direction:column;align-items:center;gap:14px;margin-top:26px;padding:20px 12px 0;border-top:1px solid #dbe3ed;text-align:center}
      .rtc-receipt__verification-copy{max-width:32rem}
      .rtc-receipt__verification-title{margin:0;font-size:14px;font-weight:600}
      .rtc-receipt__verification-hint{margin:4px 0 0;color:#64748b;font-size:12px}
      .rtc-receipt__qr{display:block;align-self:center;width:min(208px,64vw);aspect-ratio:1;flex:0 0 auto;margin-inline:auto;padding:8px;border:1px solid #dbe3ed;border-radius:10px;background:#fff}
      .rtc-receipt__qr svg{display:block;width:100%;height:100%}
      .rtc-receipt__actions{margin-top:22px}
      @media(max-width:600px){.rtc-receipt{margin:12px auto;padding:22px 18px}.rtc-receipt__fields{grid-template-columns:1fr}.rtc-receipt__field{padding:12px 0}}
      @page{margin:0}
      @media(max-width:600px){.rtc-receipt__header{flex-direction:column;padding-top:4px}.rtc-receipt__kind{position:static;transform:none}}
      @media print{
        html,body{width:auto;margin:0!important;padding:0!important;background:#fff}
        .rtc-receipt{box-sizing:border-box;width:48mm;max-width:48mm;margin:0 auto;padding:0;border:0;border-radius:0;box-shadow:none;color:#000;font-size:11pt;line-height:1.35;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        .rtc-receipt__header{flex-direction:column;gap:2mm;padding:0 0 3mm}
        .rtc-receipt__brand{gap:2mm;font-size:8pt;letter-spacing:.04em}
        .rtc-receipt__brand img{width:17mm;height:17mm}
        .rtc-receipt__kind{position:static;transform:none;font-size:8pt;letter-spacing:.08em}
        .rtc-receipt__title{margin:4mm 0 1mm;font-size:15pt;line-height:1.2;letter-spacing:0}
        .rtc-receipt__subtitle{font-size:9pt}
        .rtc-receipt__fields{grid-template-columns:1fr;margin-top:3mm}
        .rtc-receipt__field{padding:2mm 0;border-bottom:1px solid #cbd5e1;break-inside:avoid}
        .rtc-receipt__field dt{font-size:8.5pt;letter-spacing:.04em}
        .rtc-receipt__field dd{margin:1mm 0 0;font-family:inherit;font-size:9pt!important;font-style:normal;font-weight:600;line-height:1.2!important;letter-spacing:normal;text-transform:none;white-space:nowrap}
        .rtc-receipt__verification{gap:2.5mm;margin-top:4mm;padding:3mm 0 0;break-inside:avoid}
        .rtc-receipt__verification-title{font-size:10.5pt}
        .rtc-receipt__verification-hint{font-size:8.5pt;line-height:1.3}
        .rtc-receipt__qr{width:32mm;padding:1mm;border:0}
        .rtc-receipt__actions{display:none}
      }
    `}</style>
    <main className="rtc-receipt">
      <header className="rtc-receipt__header">
        <div className="rtc-receipt__brand"><Image alt="RTC" height={88} priority src="/icons/rtc-512.png" width={88} /><span>BORDER VEHICLE TAX COLLECTION</span></div>
        <span className="rtc-receipt__kind">Payment receipt</span>
      </header>
      <dl className="rtc-receipt__fields">{fields.map(([label, value]) => <div className="rtc-receipt__field" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <section aria-label="Receipt verification" className="rtc-receipt__verification">
        <div className="rtc-receipt__verification-copy"><p className="rtc-receipt__verification-title">Verify this receipt</p><p className="rtc-receipt__verification-hint">Scan the code to check the payment status against RTC records.</p></div>
        <div className="rtc-receipt__qr"><QRCodeSVG bgColor="#ffffff" fgColor="#0f172a" level="M" marginSize={4} size={144} title="Scan to verify this receipt" value={receipt.verificationUrl} /></div>
      </section>
      <div className="rtc-receipt__actions"><ReceiptPrintButton /></div>
    </main>
  </>;
}
