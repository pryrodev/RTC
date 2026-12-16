export type ReceiptDocumentInput = {
  receiptNumber: string; issuedAt: string; paymentReference: string; operationReference: string;
  vehiclePlate: string; borderPost: string; taxTypes: string; amount: string; currency: string;
  method: string; confirmationCode: string;
};

function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!); }

export function renderPaymentReceiptDocument(receipt: ReceiptDocumentInput) {
  const safe = Object.fromEntries(Object.entries(receipt).map(([key, value]) => [key, escapeHtml(value)])) as ReceiptDocumentInput;
  const date = new Date(receipt.issuedAt);
  const issuedAt = Number.isNaN(date.getTime())
    ? safe.issuedAt
    : new Intl.DateTimeFormat("en-RW", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(date);
  const fields = [
    ["Receipt number", safe.receiptNumber],
    ["Verified payment date", escapeHtml(issuedAt)],
    ["Payment reference", safe.paymentReference],
    ["Operation reference", safe.operationReference],
    ["Vehicle registration", safe.vehiclePlate],
    ["Border post", safe.borderPost],
    ["Tax type", safe.taxTypes],
    ["Payment method", safe.method],
    ["Provider confirmation", safe.confirmationCode],
  ] as const;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>Payment receipt ${safe.receiptNumber}</title>
  <style>
    @font-face{font-family:Exo;src:url('/fonts/Exo-Variable.woff2') format('woff2');font-style:normal;font-weight:100 900;font-display:swap}
    *{box-sizing:border-box}
    body{margin:0;background:#f1f5f9;color:#172b45;font:15px/1.5 Exo,Arial,sans-serif}
    .receipt{width:min(100% - 32px,820px);margin:40px auto;padding:36px;background:#fff;border:1px solid #dbe3ed;border-radius:12px;box-shadow:0 2px 8px #0f172a0d}
    header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:22px;border-bottom:1px solid #dbe3ed}
    .brand{display:flex;align-items:center;gap:10px;font-size:13px;font-weight:600;letter-spacing:.02em}
    .brand-mark{display:grid;width:36px;height:36px;place-items:center;border:1px solid #cbd5e1;border-radius:8px;color:#087fae;font-weight:700}
    .kind{color:#64748b;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase}
    h1{margin:24px 0 4px;font-size:24px;line-height:1.25;letter-spacing:-.02em}
    .subtitle{margin:0;color:#64748b;font-size:14px}
    .amount{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:24px;padding:18px 20px;border:1px solid #dbe3ed;border-radius:10px;background:#f8fafc}
    .amount-label{display:block;color:#64748b;font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase}
    .amount-value{display:block;margin-top:3px;font-size:24px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
    .verified{flex:none;padding:5px 9px;border:1px solid #a7e5d2;border-radius:6px;background:#e9f8f2;color:#086448;font-size:12px;font-weight:600}
    dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:22px 0 0;border-top:1px solid #e2e8f0}
    .field{min-width:0;padding:14px 12px 12px 0;border-bottom:1px solid #e2e8f0}
    dt{color:#64748b;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
    dd{margin:4px 0 0;overflow-wrap:anywhere;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
    .notice{margin:20px 0 0;padding:12px 14px;border-left:3px solid #94a3b8;background:#f8fafc;color:#475569;font-size:13px}
    .actions{margin-top:22px}
    button{min-height:40px;padding:0 16px;border:0;border-radius:7px;background:#078ece;color:#fff;font:600 14px Exo,Arial,sans-serif;cursor:pointer}
    button:hover{background:#067db5}
    @media(max-width:600px){.receipt{margin:12px auto;padding:22px 18px}.amount{align-items:flex-start}.amount-value{font-size:21px}dl{grid-template-columns:1fr}.field{padding:12px 0}}
    @page{size:A4;margin:16mm}
    @media print{body{background:#fff;font-size:12pt}.receipt{width:100%;max-width:none;margin:0;padding:0;border:0;border-radius:0;box-shadow:none}.amount{break-inside:avoid}.field{break-inside:avoid}.notice{break-inside:avoid}.actions{display:none}header{padding-bottom:16px}h1{margin-top:20px}}
  </style>
</head>
<body>
  <main class="receipt">
    <header>
      <div class="brand"><span class="brand-mark" aria-hidden="true">RTC</span><span>Border vehicle tax collection</span></div>
      <span class="kind">Payment receipt</span>
    </header>
    <h1>Payment received</h1>
    <p class="subtitle">A record of the provider-verified payment.</p>
    <section class="amount" aria-label="Verified payment amount">
      <div><span class="amount-label">Amount received</span><strong class="amount-value">${safe.amount} ${safe.currency}</strong></div>
      <span class="verified">Verified</span>
    </section>
    <dl>${fields.map(([label, value]) => `<div class="field"><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
    <p class="notice">This receipt confirms payment only. It does not confirm that the vehicle has been cleared.</p>
    <div class="actions"><button type="button" onclick="window.print()">Print receipt</button></div>
  </main>
  <script>window.addEventListener("load",function(){document.fonts.ready.then(function(){window.print()})})</script>
</body>
</html>`;
}
