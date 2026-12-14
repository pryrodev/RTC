# RTC development constraints

This repository implements the Rwanda Border Vehicle Tax Collection System described in `README.md`. Read that specification before making changes and preserve existing work.

## Mandatory constraints

- Keep the architecture a Next.js App Router modular monolith. Do not add a separate API framework, MongoDB, Firebase authentication, or another ORM.
- Use strict TypeScript, reusable components, explicit types, Zod validation, and server-side authorization. Keep business rules in domain services, not React components or route handlers.
- Enforce role, active-account, assigned-border, and approved-device checks on every protected server operation. UI visibility is never authorization.
- Do not invent tax rules, official policies, government APIs, identity requirements, provider endpoints, or provider response fields. Use synthetic fixtures and clearly labeled mocks only in development. Fail closed in production when approved rules or integrations are unavailable.
- Do not treat payment as legal clearance. Only server-verified provider payment can issue a receipt. Never collect or store card numbers, PINs, or mobile-money credentials.
- Support PostgreSQL and MySQL through Prisma with provider-specific schemas, migrations and server-only driver adapters. Use decimal database types for money, never floating point; serialize monetary amounts as strings. Preserve immutable historical rule snapshots and financial records.
- Keep provider adapters server-only and secrets out of client bundles. Never commit credentials, real identity documents, or payment data.
- Do not persist identity data or payment secrets offline. Never cache authenticated APIs, receipts, identity documents, or payment pages in the service worker.
- Record sensitive actions in redacted audit logs. Use transactions and unique constraints for financial state changes and notification deduplication.
- Use Exo (not Exo 2) throughout the interface, with accessible responsive layouts and sans-serif fallback. Do not use unapproved government logos or imply endorsement.
- Follow the phase order and acceptance criteria in `README.md`. Run and report applicable lint, type checks, tests, migrations, and builds for each phase; never claim a check passed unless it ran.
- Keep `README.md` accurate as architecture and commands change. Document unresolved policy decisions and distinguish mocks from real integrations.
- Never run destructive database commands against production.
- Payment attempts are financial history: never hard-delete them, accept client amounts, trust callback success, or let an administrator manually mark them paid. Only server-side Pesapal status verification with matching tracking ID, merchant reference, amount and currency may issue a receipt.
- Pesapal hosted checkout requires a payer email or phone. Collect it transiently for the provider request; never save it in payment events, audit logs, or RTC tables. Never collect card data, CVV, PINs, or mobile-money credentials.
- Keep payment, verification, and reconciliation statuses separate. A verified payment may move an operation only to READY_FOR_CLEARANCE; it never completes clearance. Do not enable refunds until provider support and stakeholder authorization are confirmed.

## Reporting constraints

- Build reports from existing authorized domain records. Do not introduce duplicate reporting tables or fictional statistics.
- Enforce report-role authorization in server pages and route handlers. Finance access is limited to explicitly authorized financial reports; UI visibility alone is not authorization.
- Use Africa/Kigali date boundaries converted to UTC, Zod-validated URL filters, and database-backed filter values.
- Keep currencies separate and calculate money with Prisma Decimal. Count only server-verified provider transactions as collected revenue; subtract confirmed refunds and reversals without double counting. Preserve duplicate successful transactions and flag them for reconciliation.
- Use immutable operation and assessment snapshots for historical reporting when available. Never label an assessment overdue without an authorized deadline or claim verified provider payments are settled funds.
- Prevent CSV formula injection, bound or stream exports, omit identity data and provider payloads, and audit sensitive report exports. PDF downloads must be generated as a purpose-designed report document rather than a print of the dashboard UI.
- Document unavailable report sources instead of estimating them. Update README.md when report definitions, permissions, or export behavior changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
