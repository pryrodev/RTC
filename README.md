# RTC â€” Rwanda Border Vehicle Tax Collection System

RTC is the repository and prototype project identifier. The official service name and responsible authority remain subject to stakeholder confirmation.
Development specification for Codex | MVP | Draft for stakeholder approval

1. Project overview
Build a centralized cashless vehicle tax collection platform for Rwanda border posts. Operators identify vehicles, register new records, assess applicable taxes, initiate digital payments and issue verified receipts. Central administrators manage borders, devices, operators, vehicle categories and tax rules; finance personnel monitor and reconcile revenue.

This is a proposed system, not an authorized government service. The official name, responsible authority, tax policies and production integrations are pending confirmation.
2. Instructions for Codex
- Read this entire README before writing code. Inspect the existing repository before modifying it; preserve existing work.
- If the repository is empty, initialize the stack below. Use npm and commit the lockfile. Select mutually compatible stable package versions and document them; do not silently switch frameworks.
- Implement in the phase order in section 15. For each phase, run lint, type checks, relevant tests and migrations as applicable; report failures and remaining work. Do not claim tests passed unless executed.
- Keep business logic in domain services, not React components or route handlers. Use strict TypeScript, reusable components, explicit types and server-side validation.
- Do not invent official tax rates, government APIs, identity requirements or provider endpoints. Use clearly labeled synthetic fixtures and sandbox adapters only for development. Fail closed in production if required integrations or approved rules are absent.
- Never commit credentials, real identity documents or payment data. Do not run destructive database commands against production.
- Keep this README current with actual commands and architecture. Create a root AGENTS.md containing these mandatory development constraints so subsequent Codex sessions inherit them.
3. Mandatory technology stack
Layer	Technology
Full-stack framework	Next.js App Router, React, TypeScript
API	Next.js Route Handlers, Node.js runtime
Styling	Tailwind CSS
Components	shadcn/ui, Lucide icons
Typography	Exo (not Exo 2), via next/font/google or locally hosted licensed Exo files
Database	PostgreSQL or MySQL, selected with DB_PROVIDER
ORM	Prisma, migrations and seed script
Authentication	Better Auth with Prisma adapter
Authorization	Server-side RBAC and border/device scope checks
Validation	Zod
Forms	React Hook Form
PWA	Web app manifest, service worker, installable responsive operator interface
Camera	Browser MediaDevices/getUserMedia over HTTPS; file capture fallback
AI/OCR	NVIDIA OCR/vision integration through a replaceable server-side adapter
Payments	Pesapal hosted checkout, server-side status verification
Charts	Recharts
Testing	Vitest, Playwright, PostgreSQL and MySQL integration tests
Deployment	Docker, Docker Compose for local PostgreSQL or MySQL; production hosting TBD
Version control	Git/GitHub


Use a modular monolith, not microservices for MVP. Do not introduce a separate Express/NestJS backend, MongoDB, Firebase authentication or a second ORM. NVIDIA model selection, licensing, free-tier limits and Pesapal Rwanda merchant/channel support must be verified against provider documentation before real integration. Free production inference is not assumed.
4. Architecture and repository layout
```mermaid
flowchart TD
 A[Admin web dashboard] --> API[Next.js server API]
 B[Border operator PWA] --> API
 API --> AUTH[Better Auth and authorization]
 API --> V[Vehicle and operation services]
 API --> T[Tax assessment service]
 API --> P[Payment and receipt services]
 API --> O[OCR adapter]
 V --> DB[(PostgreSQL or MySQL via Prisma)]
 T --> DB
 P --> DB
 O --> N[NVIDIA inference]
 P --> PS[Pesapal hosted checkout]
 PS --> W[Notification endpoint]
 W --> P
```
src/
  app/
    (auth)/login/
    (admin)/admin/
    (operator)/operator/
    api/auth/[...all]/
    api/v1/
    layout.tsx
    manifest.ts
  modules/
    auth/ users/ borders/ devices/ vehicles/ categories/
    operations/ tax-rules/ assessments/ payments/ ocr/
    receipts/ reports/ reconciliation/ audit-logs/
  components/ui/
  components/layout/
  lib/             # db, auth, env, permissions, money, errors
  hooks/
  types/
prisma/schema.prisma
prisma/migrations/
prisma/seed.ts
public/            # icons, service worker, static assets
tests/            # unit, integration, e2e (root directory)
.env.example
compose.yaml
Dockerfile
AGENTS.md
README.md
Each module should contain schemas, service functions, authorization checks and tests as appropriate. Keep provider adapters server-only. Never import secrets into client bundles.
5. Users and access control
Role	Permissions
CENTRAL_ADMIN	Manage border posts, operators, devices, categories and effective-dated rules; view all authorized reports and audit history
BORDER_OPERATOR	Work only at assigned active borders on approved devices; register vehicles, confirm OCR, create operations/assessments, initiate payments and issue receipts
FINANCE	View authorized collections, reconcile settlements and investigate discrepancies; no tax-rule editing
AUDITOR	Read-only access to explicitly authorized records and audit events
Driver/owner	External payer; no account required in MVP


Disable public signup. Provision staff through authorized administration. Require administrator MFA before production. Check role, active account, border assignment and device authorization on every protected server action; UI visibility is not authorization. Device enrollment uses a revocable server-issued credential, not browser fingerprinting alone. Record device revocation and account changes. Global vehicle lookup must expose only the minimum information needed by operators, not unrelated border history or identity documents.
6. Functional requirements
ID	Module	Requirements
FR-01	Authentication	Login/logout, session management, account activation/deactivation, role assignment
FR-02	Borders/devices	Create/edit/disable border posts, assign staff, enroll/approve/revoke devices
FR-03	Vehicles	Search by normalized plate and issuing country; register missing vehicles; category and registration details; duplicate detection
FR-04	Operations	New registration, import, export workflows; record border, operator, vehicle, time and status
FR-05	OCR	Camera capture, plate recognition, authorized document OCR, confidence and manual correction
FR-06	Categories/rules	Manage vehicle categories and approved effective-dated tax rules, currency and movement applicability
FR-07	Assessment	Calculate on server, snapshot rule version and amount, show review before payment
FR-08	Payments	Pesapal card/mobile money checkout, pending/failed/expired/verified status, retry safely, history
FR-09	Receipts	Unique receipt only after verified payment, printable view and authorized reprint
FR-10	Reporting	Daily collections, border/category breakdown, pending/failed payments, CSV exports, reconciliation
FR-11	Audit	Record sensitive actions, actor, border, target, timestamp, reason and redacted changes
FR-12	PWA	Installable operator interface, connectivity indicators, safe retries, camera and manual fallback


Out of scope: cash payments, GPS/live vehicle tracking, automated border clearance, automatic refunds and unconfirmed government registry integrations. Do not treat payment as legal clearance. Driver identity fields and document types are configurable only after policy confirmation; do not require national ID, passport or driving licence by default.
7. Border operator workflow
1. Sign in; validate active border assignment and approved device.
2. Select operation type (new registration/import/export; actual taxable events pending policy).
3. Capture plate image or enter plate manually; confirm extracted plate and issuing country.
4. Search registry; select existing vehicle or register a new one. Confirm category and only authorized identity/vehicle documents.
5. Create border operation and request server-side assessment. If no unique approved applicable rule exists, stop and escalate.
6. Display assessment reference, rule, amount and currency; operator confirms.
7. Initiate hosted Pesapal checkout. Driver pays using supported card/mobile money channels.
8. Show pending until server verifies provider transaction, reference, amount and currency.
9. Issue one receipt after verified payment; allow authorized reprint without creating another receipt.
10. Finance reconciles verified payments with provider settlement records.
Network failure: never confirm offline payments. MVP may keep non-sensitive form state in memory; do not persist identity data or payment secrets offline. On reconnect query server state before retrying. Unreadable OCR must allow manual entry. Missing rules, mismatched payments and duplicate charges require review.
8. Data model (Prisma design contract)
Use UUIDs for domain entities, UTC timestamps, foreign keys and explicit indexes. Better Auth owns its User, Session, Account and Verification models; extend User or use related StaffProfile without duplicating authentication tables.
Entity	Core fields and constraints
StaffProfile	userId unique FK, role, active status
BorderPost	id, unique code, name, active
BorderAssignment	userId, borderId, active; unique pair
Device	id, borderId, label, credential hash, status, lastSeenAt, revokedAt
VehicleGroup	id, unique code, name, description, active
VehicleCategory	id, unique immutable code, name, groupId, description, active
Vehicle	id, normalizedPlate, issuingCountry, categoryId, optional registration metadata; unique plate/country
Person/Document	restricted minimal identity reference, document type, verification status; optional until policy confirmed
BorderOperation	id, vehicleId, borderId, operatorId, deviceId, movementType, status, createdAt
TaxRule	id, categoryId, movementType, version, currency, decimal amount, effectiveFrom, effectiveTo, draft/approved/inactive status, approver and approval timestamp
Assessment	id, operationId, taxRuleId, ruleVersion, amount, currency, status, reference unique, createdAt
PaymentAttempt	id, assessmentId, provider, merchantReference unique, providerTrackingId unique when present, channel, amount, currency, status, verifiedAt
PaymentEvent	id, paymentAttemptId, deduplication key unique, redacted event metadata, receivedAt
Receipt	id, assessmentId unique, paymentAttemptId unique, receiptNumber unique, issuedAt
AuditLog	id, actorId, borderId, action, entityType, entityId, redacted metadata, createdAt
Settlement/Reconciliation	provider reference, payment linkage, gross/net amounts where supplied, status, reviewer, timestamps


Relationships: BorderPost 1:N Device/BorderOperation; VehicleGroup 1:N VehicleCategory; VehicleCategory 1:N Vehicle/TaxRule; TaxRule approver references User; Vehicle 1:N BorderOperation; BorderOperation 1:N Assessment; Assessment 1:N PaymentAttempt and 0:1 Receipt. Vehicle records are implemented with a unique normalized plate and issuing-country pair, a required category relation and historical retention. Operator registration and border-operation workflows are still planned. Use indexes on border/date, vehicle lookup, assessment/payment status and provider references. Prevent multiple active payable assessments for the same obligation unless policy explicitly permits them. Use transaction-safe constraints (including SQL migrations for partial unique indexes if needed).

Use Prisma Decimal mapped to the selected database's exact decimal type for monetary amounts, never floating-point arithmetic. Serialize monetary values as strings in API responses; validate currency precision. No hardcoded tax rates or currency assumptions in production. Historical records retain immutable rule snapshots. Prevent ambiguous approved rule overlaps using transaction-safe validation. Financial records must not be hard-deleted. The admin Tax Rules module stores generated stable rule identities, editable draft versions, separate approver/legal-reference verification and deactivation reasons. Rule amounts use Prisma Decimal(20,6) and are serialized as strings. Configured currency precision is enforced. Only fixed per-crossing calculations are enabled; tax type and currency catalogs begin empty. No official tax rates, exemption policies, vehicle weight units, movement vocabulary or currency assumptions are seeded. Administrative simulations and any later assessment snapshots use only approved effective-dated rules and exemptions, fail closed on missing information or conflicts, and do not constitute legal clearance. The assessment model stores idempotency keys and immutable rule snapshots for future operation workflows; vehicle and border-operation integration is not implemented yet.
9. API contract
Prefix domain endpoints with /api/v1; Better Auth uses /api/auth/[...all]. Use JSON, Zod schemas, pagination and consistent errors. Successful responses use data and optional meta; errors use error: { code, message, requestId }. Return 401 unauthenticated, 403 unauthorized, 404 missing or concealed resources, 409 conflicts, 422 invalid business input and 503 unavailable integrations.
Method	Endpoint	Purpose
GET/POST	/borders	List/create borders
PATCH	/borders/:id	Update/disable border
GET/POST	/users	List/provision staff
PATCH	/users/:id	Change status/role
POST	/users/:id/assignments	Assign border
GET/POST	/devices	List/enroll devices
POST	/devices/:id/approve	Approve device
POST	/devices/:id/revoke	Revoke device
GET/POST	/vehicles	Search/register vehicle
GET/PATCH	/vehicles/:id	Read/update authorized details
GET/POST	/categories	List/create categories
PATCH	/categories/:id	Update category
GET/POST	/tax-rules	List/create draft rules
PATCH	/tax-rules/:id	Edit a draft rule version only
POST	/tax-rules/:id/approve	Approve rule version
POST	/tax-rules/:id/deactivate	Deactivate a rule without deleting its history
POST	/ocr/plate	Extract plate candidates
POST	/ocr/document	Extract authorized document fields
GET/POST	/operations	List/create border operations
GET	/operations/:id	Operation details
POST	/assessments	Calculate and persist assessment
GET	/assessments/:id	Assessment details
POST	/assessments/:id/payments	Initiate payment (idempotency key required)
GET	/payments/:id	Read local payment status
POST	/payments/:id/refresh	Verify provider status
GET/POST	/payments/pesapal/ipn	Provider notification, method per verified provider contract
GET	/receipts/:id	Authorized printable receipt
GET	/reports/collections	Filtered verified collections
GET	/reports/collections/export	Authorized CSV export
GET/POST	/reconciliation	List/create reconciliation records
GET	/audit-logs	Authorized audit history


Example assessment input: { "operationId": "uuid" }. Server resolves category, movement, border and effective rule; never accept client-supplied tax amounts as authoritative. Example response: { "data": { "id": "uuid", "reference": "demo-reference", "amount": "1000", "currency": "RWF", "status": "UNPAID" } }. Amount is synthetic, not an official rate. Use server-side scope checks on every ID and list filter.
10. NVIDIA OCR integration
Define an OcrProvider interface with recognizePlate(image) and recognizeDocument(image, documentType). Return candidate values, optional confidence, provider/model identifier and structured errors. Confidence may be unavailable; do not fabricate it. Use manual confirmation for all extracted values. Preserve original and corrected text only where authorized; log verification without unnecessary personal data.

Capture through browser camera, allow file input fallback, validate MIME/content and size, strip metadata where appropriate, apply rate limits/timeouts and avoid retaining raw images by default. Send images only through server-side adapter. Treat OCR text as untrusted data, never instructions. Evaluate representative Rwanda and foreign plates, lighting, blur and document formats. NVIDIA model and endpoint must be selected using official documentation and approved privacy/data transfer arrangements. Do not invent a model name or promise free inference. Implement a clearly labeled mock provider for local tests; production must reject mock mode.
11. Pesapal payments and integrity
Implement a PaymentProvider interface for checkout initiation and authoritative status lookup. Use Pesapal's documented sandbox/production APIs, authentication and notification registration; confirm supported channels, currencies, merchant account and API version. Do not invent endpoints or response fields.
- Generate a unique merchant reference and persist an attempt before external calls. Use an idempotency key scoped to the assessment and operation; reject conflicting reuse.
- Allow at most one unresolved payable attempt per assessment; use transactional locking/constraints. On uncertain provider response, reconcile before initiating another attempt. Do not blindly retry checkout creation.
- Redirect to provider-hosted checkout; never collect card numbers, PINs or mobile money credentials.
- Browser return and provider notifications are triggers to verify, not proof of payment. Verify server-to-server status, tracking/merchant references, amount and currency against the stored attempt.
- Atomically transition verified attempt and assessment, create exactly one receipt and audit event. Duplicate or out-of-order notifications must not duplicate revenue or downgrade verified status. A later verified reversal is a distinct audited event.
- Flag mismatches, duplicate external charges and unknown references for finance review. Do not automatically refund or silently discard extra payments.
- Use retry/backoff for safe status lookups and a reconciliation process for stuck pending payments. Redact secrets and personal information from logs.
PaymentAttempt states: CREATED, PENDING, VERIFIED_PAID, FAILED, EXPIRED, REVIEW_REQUIRED, REVERSED, REFUNDED. Assessment states: UNPAID, PENDING, PAID, REVIEW_REQUIRED, VOIDED, REVERSED. Enforce legal transitions in domain services. A failed attempt does not cancel the underlying assessment; permit retry only after confirming previous attempt cannot settle. Refund/reversal execution is outside MVP; record verified external events and authorized review.
12. UI/UX and Exo typography
Design a professional, modern, accessible government-service-style interface without using unapproved official logos or claiming government endorsement. Use Exo throughout headings, body text, forms, buttons, tables and charts. Use a sans-serif fallback. Do not substitute Exo 2.

Example root layout setup:
import { Exo } from 'next/font/google';
import './globals.css';
const exo = Exo({ subsets: ['latin'], variable: '--font-exo', display: 'swap' });
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={exo.variable}><body>{children}</body></html>;
}
body { font-family: var(--font-exo), sans-serif; }
button, input, select, textarea { font: inherit; }
Map Tailwind's sans token to var(--font-exo) using the installed Tailwind version's configuration. Use local licensed Exo files with next/font/local if build-time font downloads are unavailable. Apply tabular numerals to financial values. Use a restrained navy/teal palette, neutral surfaces, accessible contrast, consistent spacing and semantic status colors. No excessive gradients or decorative animations. Support keyboard navigation, focus states, labels, loading/empty/error states and mobile touch targets. English initially; keep labels translation-ready for future Kinyarwanda support.
Admin pages
- /login: staff authentication.
- /admin: verified revenue, transaction counts, pending/failed counts, trends, border/category charts, recent payments; date and border filters.
- /admin/borders, /admin/users, /admin/devices: searchable tables, forms, status controls and confirmation dialogs.
- /admin/vehicles, /admin/categories, /admin/tax-rules: registry, category management, draft/approve rule versions and effective dates.
- /admin/operations, /admin/payments, /admin/receipts: searchable records and details with scope checks.
- /admin/reports, /admin/reconciliation, /admin/audit-logs: finance and audit workflows.
Operator PWA pages
- /operator: assigned border, device status, new operation, recent authorized operations.
- /operator/scan: camera preview, capture, OCR progress, manual correction.
- /operator/vehicles: search/register vehicle and confirm category.
- /operator/operations/new: step-by-step operation and assessment review.
- /operator/payments/[id]: checkout, pending status, refresh and verified result.
- /operator/receipts/[id]: receipt and print action.
- /operator/history: scoped transaction history.
PWA manifest includes name, short name, icons, start URL and standalone display. Service worker caches only versioned public assets/offline shell, never authenticated API responses, receipts, identity documents or payment pages. Use network-only for sensitive routes. Clear user-specific client state on logout. Show offline warning and disable payment initiation when disconnected. Camera requires HTTPS except localhost.
13. Security and operational requirements
- HTTPS, secure HttpOnly cookies, session expiration, CSRF/origin protection, least privilege, MFA for admins, login/OCR/payment rate limiting.
- Validate all inputs; use parameterized Prisma queries, safe CSV export (prevent formula injection), redacted structured logs and request IDs.
- Restrict identity data, define retention/deletion and access policy, encrypt transport/storage and backups. No raw card data. Obtain applicable Rwanda data protection and tax compliance approval before production.
- Audit changes to roles, devices, rules, assessments, payment verification, receipts and reconciliation. Restrict audit writes to server services; prevent ordinary users from editing/deleting audit entries.
- Use database transactions for monetary state changes, unique constraints for deduplication, and tested backup restoration. Monitor provider failures, pending payment age and application health.
- Separate development, staging and production credentials/databases. Production startup must fail if mock providers or required secrets are missing.
14. Local setup and configuration
Codex must create and maintain these commands in package.json; they are target commands, not claims that a repository already exists.
npm ci                 # after lockfile is created; npm install on initial scaffold
cp .env.example .env
docker compose up -d db # PostgreSQL when DB_PROVIDER=postgresql
docker compose --profile mysql up -d db-mysql # MySQL when DB_PROVIDER=mysql
npm run db:generate # generates both provider-specific Prisma clients
npm run db:migrate # uses DB_PROVIDER to select the schema and migrations
npm run db:seed
npm run auth:bootstrap-admin # after the database is migrated; development only
npm run auth:create-operator # development only; creates an operator, border assignment and approved test device
npm run dev
npm run lint
npm run typecheck
npm run test
npm run test:e2e
npm run build
Use the Prisma version's supported environment/config conventions. Seed synthetic borders, categories, staff and draft demo rules only; demo approved rules may be enabled explicitly in isolated test databases. Do not ship default production passwords. Bootstrap admin through a documented secure command. Example environment contract (names are application-defined, not provider API fields):

RTC uses the lockfile-resolved versions Next.js 16.5.1, React 19.3.1, Prisma 7.10.1, Better Auth 1.7.30, Tailwind CSS 4.3.5 and Zod 4.6.7. Exo is vendored locally under the SIL Open Font License so builds do not depend on Google Fonts availability. `DB_PROVIDER` selects `postgresql` or `mysql`; provider-specific Prisma schemas, generated clients, migrations and server-only adapters are included. The app also includes Better Auth email/password sign-in with public signup disabled, central admin and border operator route folders, staff role/profile and border/device models, and server-side access checks. Admin and operator routes have role-specific responsive shells with collapsible sidebars, mobile drawers, account identity and sign-out. `/admin/borders` supports searching, status filters, pagination, creation, renaming and confirmed activation/deactivation with central-admin API checks; changes write redacted audit events transactionally. `/admin/users` supports operator account creation, optional contact phone, searchable status-filtered lists, assignment of one or more active border posts, and account activation/deactivation. Deactivation revokes existing sessions. Passwords are hashed and excluded from responses and audit records. `/admin/devices` opens on the border-post tab and provides device inventory, one-time server-issued activation codes, later assignment to active border posts, approval and revocation. Device inventory requires a unique serial number and supports optional manufacturer and model. Reassigning an approved device returns it to pending approval; revoked devices cannot be reassigned or reactivated. Device status and assignment changes are audited. `/admin/categories` manages dynamic vehicle groups and categories with server-side search, group/status filters, pagination, Zod validation, immutable category codes, soft activation/deactivation and audited central-admin APIs. Groups cannot be deactivated while they contain active categories. The seed ensures five initial groups and twelve proposed internal category codes idempotently. These codes are internal proposals, not official Rwanda Revenue Authority classifications. `/admin/tax-rules` manages generated rule identities and editable draft versions, separate approval with legal-reference attestation, effective-date and eligibility filters, deactivation, and audit history. Catalogs for tax types and currencies are admin-configured and start empty. Approved exemptions require separate review and approval; supporting evidence is stored as a reference only, with no document upload. The admin-only simulator previews currently approved matching rules and exemptions using exact decimal amounts; it creates no assessment and is not legal clearance. Only fixed per-crossing rules are enabled. No official rates, exemption policies, tax-type list, currency list, movement vocabulary, or weight units are prefilled. Rule and exemption schema changes use additive provider-specific migrations. PostgreSQL schema application is verified by the local database migration history; MySQL has been schema-validated but not applied to a MySQL server. `/admin/operations` provides a filtered, paginated operation register, CSV export, and details with vehicle snapshots, assessment lines, payment/receipt records and event/audit history. `/operator/operations/new` supports vehicle lookup or registration, operation start, manual plate/country confirmation and server-side assessment; `/operator/history` is scoped to the operator and assigned border. OCR evidence, payment attempts and receipts are modeled for later integration only. No OCR provider is called and no images or driver identity data are collected. No Pesapal adapter or verified payment endpoint is implemented; operations that require payment remain `AWAITING_PAYMENT`, and clearance transitions remain disabled until authoritative provider verification is available.

Progress: scaffold and initial authentication/access-control foundation are in place. `/` redirects to `/login`; successful sign-in routes central administrators to `/admin` and border operators to `/operator`. Central admin production access requires an MFA-enabled account. Operator access requires an active border assignment and an approved, border-assigned device credential. `npm run auth:bootstrap-admin` provisions the initial central administrator in development after migrations. `npm run auth:create-operator` provisions a development operator with a border assignment and approved test device, then prints the device activation code once. The operator signs in at `/login` and activates the current browser before entering the workspace. This command is disabled in production; production device approval and operator provisioning must go through an authorized administration workflow. PostgreSQL and MySQL schemas and provider-specific migrations are included. PostgreSQL migrations, including the tax-rule engine, generated index-alignment migration and vehicle registry, were applied to the local `rtc` database with `npm run db:deploy`. MySQL migrations are present and the schema validates, but they have not been applied to a MySQL database. The admin dashboard, border-post, operator account, device management, read-only vehicle registry, vehicle classification, tax rule and exemption management, configurable tax catalogs, admin-only tax rule simulator, and initial Border Operations module are implemented. The Border Operations and vehicle-attribute migrations are present for both providers. The PostgreSQL migrations were applied to the configured local `rtc` database with `npm run db:deploy`; the MySQL migrations have not been applied to a MySQL server. Vehicle records now store optional gross weight, axle count, seating capacity, usage and trailer configuration. Operations copy these fields into a verification-time snapshot, and assessments read only that snapshot.

DB_PROVIDER=postgresql # or mysql
DB_HOST=localhost
DB_PORT= # optional; defaults to 5432 for PostgreSQL or 3306 for MySQL
DB_NAME=border_tax
DB_USER=rtc
DB_PASSWORD=your-local-password
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
APP_URL=http://localhost:3000
OCR_PROVIDER=mock
NVIDIA_API_KEY=
NVIDIA_OCR_BASE_URL=
NVIDIA_OCR_MODEL=
PAYMENT_PROVIDER=mock
PESAPAL_ENV=sandbox
PESAPAL_CONSUMER_KEY=
PESAPAL_CONSUMER_SECRET=
PESAPAL_IPN_ID=
Validate environment on server startup; never prefix secrets with NEXT_PUBLIC_. `.env.example` uses `OCR_PROVIDER=mock` for local development only, and the mock returns no recognized plate. Production must set `OCR_PROVIDER=nvidia`, `NVIDIA_OCR_BASE_URL` to a privately hosted NVIDIA NIM endpoint, and `NVIDIA_OCR_MODEL` to the served model; `NVIDIA_API_KEY` is only needed when the private NIM gateway requires it. Mock OCR and payment providers are rejected at runtime. The public NVIDIA API trial host is blocked for plate/document images because its trial terms warn against confidential or personal data and state that trial inputs can be recorded for product improvement. The OCR adapter uses Nemotron OCR v2 general text detections; it is not a dedicated automatic license-plate detector and it does not infer issuing country. Plate-like text matches are suggestions only, and confidence is shown only when returned by NVIDIA for a single matching text detection. No raw OCR image is retained. NIM self-hosted usage still requires review of NVIDIA container/model license terms, local GPU/runtime cost, security updates, and the applicable privacy and data-transfer approvals before production. OCR request limits are database-backed at ten requests per operator per minute. Document OCR currently returns unavailable: the approved document types and fields have not been specified, so identity-document extraction is blocked. Use a Node-capable Next.js host and managed PostgreSQL or MySQL, or Docker on a secured server. Set DB_PROVIDER, DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD for the selected provider. Use `prisma migrate deploy` in a controlled release step, not `migrate dev`. Configure HTTPS, backups, monitoring and scheduled reconciliation before production.
15. Implementation plan (eight-day prototype target)
Phase	Deliverables and completion gate
Day 1	Scaffold Next.js, Exo, Tailwind, shadcn, Prisma/Postgres, env validation, CI scripts; app builds
Day 2	Better Auth, roles, border assignments, device approval, admin layout; scope tests pass
Day 3	Vehicle registry, categories, operation workflows; duplicate and validation tests pass
Day 4	Camera/PWA capture, OCR adapter and manual confirmation; mock tests and real model feasibility review
Day 5	Effective-dated tax rules, assessments, money handling and audit; rule tests pass
Day 6	Payment adapter, Pesapal sandbox if credentials available, verification, idempotency, receipts; concurrency tests pass
Day 7	PWA installability, reports, exports, reconciliation, responsive UI; offline and access tests pass
Day 8	E2E tests, security review, demo deployment, documentation and handover; report unresolved blockers


This schedule is a proposed prototype target, not a production commitment. Do not bypass security or payment verification to meet it. If external credentials are missing, complete adapter contracts and clearly labeled mock tests, and mark real integration as blocked.
16. Acceptance tests and definition of done
- [ ] Admin can manage borders, users, devices, categories and rule versions.
- [ ] Operator cannot access another border's restricted records, edit rules or use a revoked device.
- [ ] Vehicle lookup detects duplicate plate/country; OCR can be corrected before assessment.
- [ ] Missing, inactive or ambiguous tax rule blocks assessment; historical amounts remain unchanged after rule edits.
- [ ] Client amount tampering is rejected or ignored; monetary precision is preserved.
- [ ] Sandbox verified payment creates exactly one receipt; pending/failed/mismatched payments do not.
- [ ] Concurrent checkout requests and repeated/out-of-order notifications do not duplicate collections or receipts.
- [ ] Provider timeout leaves uncertain payment pending/reviewable, not paid; safe retry/reconciliation works.
- [ ] Reports match verified ledger totals, account for verified reversals, and exclude pending payments.
- [ ] PWA installs, camera/manual fallback works, sensitive data is not cached and offline payment is blocked.
- [ ] Exo is used consistently; responsive layouts and keyboard accessibility tested.
- [ ] Lint, typecheck, unit, integration, E2E and production build pass; migration and backup restoration documented/tested as appropriate.
- [ ] Real NVIDIA/Pesapal integration tests are explicitly distinguished from mock tests.
17. Decisions requiring stakeholder confirmation
Official authority (handwritten notes appear to mention MINIFRA), official project name, legal tax basis, taxable entry/exit events, categories/rates/exemptions, currency, mandatory documents, receipt format, approved devices, operator approval process, data retention, deployment environment, NVIDIA model/budget, Pesapal merchant credentials and supported channels (the handwritten EMMA notation is unclear), and actual delivery deadline. Do not invent answers. Keep unresolved policy-dependent functionality configurable or blocked until approval.
18. First instruction to Codex
Read this README, inspect the repository and produce a short implementation plan and assumptions list. Create AGENTS.md with the mandatory constraints, then implement Day 1 and continue phase by phase. Use Exo, Next.js, PostgreSQL or MySQL selected by environment, Prisma, Better Auth, NVIDIA OCR adapter and Pesapal adapter exactly as specified. Use synthetic fixtures and clearly labeled mocks where credentials or policy are missing. Run checks after each phase, report actual results, and never present the prototype as production-ready until the required approvals and integrations are verified.

## Payment management implementation status

The initial payment module adds central-admin payment search, filters, pagination, CSV export and transaction detail pages. Operator checkout is server-authorized against the current border assignment and approved device. The application creates a local attempt before calling Pesapal, requires an idempotency key, and will not retry an unresolved or uncertain provider order. Pesapal hosted checkout uses the documented API 3.0 authentication, order, registered IPN and transaction-status endpoints. Browser returns and IPN messages are treated only as prompts for server-to-server verification. The server compares the stored tracking ID, merchant reference, Decimal amount and currency before setting VERIFIED_PAID, creating a receipt and moving an awaiting operation to READY_FOR_CLEARANCE.

Payment status, verification status and reconciliation status are separate. Amount/reference mismatches, reversals and duplicate successful attempts remain visible for finance review. Payment receipts confirm payment only and are not border clearance. Refund records are reserved for verified provider events; refund initiation remains disabled pending provider capability confirmation and stakeholder authorization. Pesapal payer email/phone is required by the provider contract and is submitted transiently for hosted checkout; RTC does not persist it. Card numbers, CVV, PINs and mobile-money credentials are never requested or stored. Payment-provider mock mode never creates a successful payment; production rejects mock providers.

Configure a publicly reachable HTTPS `APP_URL`, optional public `PESAPAL_CALLBACK_URL` (defaults to `${APP_URL}/api/pesapal/callback`), Pesapal sandbox or live credentials and set `PAYMENT_PROVIDER=pesapal`. The IPN registration command uses `PESAPAL_IPN_URL` when set; otherwise it uses the callback URL's host (or `APP_URL`) with `/api/pesapal/ipn`. Register the endpoint once per environment with `npm run payments:register-ipn`, then store the returned ID as `PESAPAL_IPN_ID`. The registration command calls Pesapal's API and must only be run after the endpoint is deployed and reachable. Pesapal Rwanda merchant onboarding, supported local payment channels, settlement file availability, legal receipt language and finance permissions remain stakeholder/provider decisions. Automated tests use synthetic provider results; live sandbox testing requires merchant credentials and a deployed public callback URL. Additive PostgreSQL and MySQL migrations are under their respective migration folders; never use `migrate reset` for payment data.

## Reports and analytics implementation status

`/admin/reports` is implemented with overview, revenue, operation, category, border performance, operator activity, payment, outstanding assessment, applied exemption, and reconciliation sections. Results use existing operation, assessment snapshot, payment, refund, reversal, exemption snapshot, and reconciliation records; no reporting tables or financial data were added. Central administrators can access all report sections. Finance-role accounts can access only overview, revenue, payment, outstanding assessment, and reconciliation reports, and see only the Reports entry in the admin navigation. Production access requires MFA. Every report export and print request is audited.

Filters are stored in URL query parameters and validated with Zod. Date presets cover 7, 30, 90, or 365 days; custom ranges are limited to 366 calendar days. Date boundaries, daily trends, and monthly revenue labels use `Africa/Kigali`, converted to UTC for database queries. Dynamic filters use database border posts, vehicle groups/categories, operators, countries, configured currencies/tax types, and recorded payment methods. Financial calculations use Prisma Decimal and keep currencies separate. Only provider-verified payment attempts count as gross collections; confirmed refunds and reversals reduce net collections without subtracting the same reversed transaction twice. Duplicate verified attempts remain in gross transaction history and are flagged by assessment. Assessment settlement rate and payment-attempt success rate are reported separately.

Historical vehicle category, group name, and registration country snapshots are preferred when presenting operations. Outstanding balances use applicable assessment lines and verified payment allocations, less confirmed refunds and reversals. There is no configured payment deadline, so reports do not label assessments overdue. Applied exemption reports require an exemption snapshot on an assessment line; merely configured exemptions are not counted as applied. Provider settlement statements are not stored by the current schema, and payments are not allocated to individual assessment tax lines, so settled-bank revenue and revenue-by-tax-type are explicitly unavailable rather than estimated. Payment amount views are provider-verified transactions, not provider settlements.

PDF export generates a purpose-designed, paginated report document with RTC branding, report period, filters, currency context, summary cards, detail tables, and page numbering; it does not capture or print the dashboard UI. PDF exports are capped at 5,000 detail rows, and the user receives a clear prompt to narrow the filters above that limit. CSV exports guard against spreadsheet formula injection. Excel export uses Excel-compatible SpreadsheetML XML without adding a dependency. Exports include report title, period, filters, generation timestamp, generating staff member, currency context, summary values, and detailed rows. Dashboard tables display at most 200 details; CSV and Excel exports fetch all matching details in 2,000-row batches, up to 100,000 records, and return a clear error above that bound. No driver identity fields or raw provider responses are exported. Additive PostgreSQL and MySQL migrations add indexes on payment paidAt/status and confirmed refund time for the reporting queries. Apply them with npm run db:deploy in each target environment; they do not alter or delete existing records.

Border post codes are generated from the border name as uppercase underscore-separated identifiers. Duplicate generated values receive a numeric suffix, and existing codes remain immutable because operator and device assignments reference border posts.

Device enrollment issues a six-digit numeric activation code that is displayed only once. The code is HMAC-protected at rest, rate-limited to ten failed activation attempts per operator in a 15-minute window, and exchanged for a fresh high-entropy browser credential after successful activation, so the numeric code cannot be reused. Previously issued 43-character device codes remain accepted for devices that have not yet activated; successful activation exchanges those codes too.

The `/operator` overview shows the signed-in operator's today and seven-day operation metrics, daily entry/exit chart, operation status distribution, payment attempt statuses and recent activity. All analytics queries are scoped by both the authenticated operator and their currently approved border assignment; dates are shown in Africa/Kigali time. The dashboard does not estimate tax totals or treat payment initiation as verified collection.

`/operator/scan` is an authenticated responsive plate scan and manual identification page. Camera capture supports front/rear selection, alignment guide, autofocus/zoom/flashlight where available, photo selection, image quality checks and preview cleanup. Images are decoded and normalized server-side, passed only to the configured private NVIDIA NIM endpoint for the request, then discarded; image bytes are not stored. Operators can correct every recognized plate, select issuing country from a searchable country list, and must confirm before the registry lookup. The service records identification method and signed, short-lived OCR evidence with the operation; the signed receipt is tied to the operator and approved device and cannot be replayed for another operation. OCR does not infer issuing country, select movement, calculate tax, mark payment, or clear vehicles. Document mode remains blocked until stakeholders approve document types, required fields, privacy/retention rules and extraction behavior; identity documents are not sent for processing. If OCR is unavailable or finds no plate candidate, operators can use the manual workflow.
