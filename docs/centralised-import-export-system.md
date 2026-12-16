# Centralised Import & Export System — Architecture & Module Coverage

> **Status: shipped and being extended — not a greenfield proposal.**
> MMS already operates a single, shared **data-transfer engine** (`@mms/contracts` →
> backend route/job helpers → shared frontend components). This document is the
> *current-state* reference and the recipe for extending it, written against the
> live codebase. It supersedes any earlier draft that framed this as a target design.

---

## 1. The shared engine (what already exists)

Import and export are **not** per-module bespoke pipelines. Every module entity that
supports bulk transfer plugs into one cross-module engine split across three layers.

### 1.1 Shared contracts & SSOT — `@mms/contracts`

Canonical entry point: [`packages/contracts/src/dataTransfer/index.ts`](../packages/contracts/src/dataTransfer/index.ts)

| Concern | Path |
| --- | --- |
| Transfer schema factory (SSOT) | [`core/moduleTransferSchema.ts`](../packages/contracts/src/dataTransfer/core/moduleTransferSchema.ts) — `createModuleTransferSchema` |
| Module coverage registry | [`registry/moduleTransferRegistry.ts`](../packages/contracts/src/dataTransfer/registry/moduleTransferRegistry.ts) |
| Import contracts | [`core/importTypes.ts`](../packages/contracts/src/dataTransfer/core/importTypes.ts) — `ImportSpec`, `ImportResult`, `ImportRowError` |
| Export contracts | [`core/exportTypes.ts`](../packages/contracts/src/dataTransfer/core/exportTypes.ts) — `ExportSpec`, `ExportColumn`, `ExportFormat`, `ExportCellExtractor` |
| Import pipeline | [`import/importPipelineRunner.ts`](../packages/contracts/src/dataTransfer/import/importPipelineRunner.ts) — `runImportPipeline`, `validateImportRows` |
| Duplicate policy | [`core/importDuplicatePolicy.ts`](../packages/contracts/src/dataTransfer/core/importDuplicatePolicy.ts), [`import/applyImportDuplicatePolicy.ts`](../packages/contracts/src/dataTransfer/import/applyImportDuplicatePolicy.ts) — `ImportDuplicatePolicy`, canonical row equality, duplicate resolution |
| Export grid builder | [`export/buildExportGrid.ts`](../packages/contracts/src/dataTransfer/export/buildExportGrid.ts) — `buildExportGrid`, `yieldExportGridChunks` |
| Canonical column resolver | [`export/resolveTransferColumns.ts`](../packages/contracts/src/dataTransfer/export/resolveTransferColumns.ts) — resolves ids against the server catalog, never client labels |
| Field visibility filter | [`export/filterExportColumns.ts`](../packages/contracts/src/dataTransfer/export/filterExportColumns.ts) |
| Serializer registry | [`export/exportSerializerRegistry.ts`](../packages/contracts/src/dataTransfer/export/exportSerializerRegistry.ts) — CSV/JSON shared; XLSX server-only |
| Per-module schemas | [`schemas/index.ts`](../packages/contracts/src/dataTransfer/schemas/index.ts) |

`createModuleTransferSchema(config)` is the single source of truth that derives, from one
`fields` array, the export columns, the cell extractor, the import mappings, the template
columns, the import-row Zod schema, and the `ExportSpec` — guaranteeing:

- **Field whitelist invariant** — internal system metadata keys (`id`, `_id`, `uuid`,
  `tenantId`, `tenant_id`, `createdAt`, `updatedAt`, `deletedAt`, `version`, `__v`,
  `syncStatus`, `shardedHash`, `hashChain`) are stripped at the root generation layer via
  `filterNonMetadataColumns()` / `isSystemMetadataKey()`.
- **Bidirectional (round-trip) symmetry** — for fields participating in both directions, an
  exported header is 1:1 the primary import header (`field.label`). A field can be marked
  `export-only` for computed columns; those never enter the template or import mapping. Each
  exporter needs a round-trip test (see §2.1).
- **One validator** — each field optionally declares its Zod shape validator; the factory
  derives `importRowSchema` from the same catalog, so backend validation cannot drift from
  the visible headers. Modules can opt into `strictImport`, required fields
  (`importRequired`), and whole-row `refineImportRow` checks for constraints their existing
  API contract already enforced. Domain authorization, uniqueness, and persistence rules stay
  in the module use cases.

The import pipeline is deterministic and per-row-error tolerant:
`parse → Zod validate → sanitize (deepSanitizeStrings) → optional transform → batch-persist`.
Per-row failures are collected as `ImportRowError` and never throw the whole job.

### 1.2 Backend route helpers & job runners

| Concern | Path |
| --- | --- |
| Standard POST `/import` | [`http/routes/registerModuleCsvImportRoutes.ts`](../packages/be-core/src/http/routes/registerModuleCsvImportRoutes.ts) |
| Standard POST `/export/csv` | [`http/routes/registerModuleCsvExportRoutes.ts`](../packages/be-core/src/http/routes/registerModuleCsvExportRoutes.ts) |
| Import job runner | [`jobs/registerModuleCsvImportJobRunner.ts`](../packages/be-core/src/jobs/registerModuleCsvImportJobRunner.ts) |
| Export job runner | [`lib/registerModuleCsvExportJobRunner.ts`](../apps/api/src/lib/registerModuleCsvExportJobRunner.ts) |
| Generic service factories | [`jobs/createModuleImportService.ts`](../packages/be-core/src/jobs/createModuleImportService.ts), [`jobs/exports/createModuleExportService.ts`](../packages/be-core/src/jobs/exports/createModuleExportService.ts) |
| Streaming CSV writer | [`jobs/exports/csvExportStreamFactory.ts`](../packages/be-core/src/jobs/exports/csvExportStreamFactory.ts) |
| Serializer resolution | [`jobs/exports/exportSerializerResolver.ts`](../packages/be-core/src/jobs/exports/exportSerializerResolver.ts), [`jobs/exports/xlsxExportSerializer.ts`](../packages/be-core/src/jobs/exports/xlsxExportSerializer.ts) |
| Contacts VCF connector | [`lib/registerContactsVcfExportJobRunner.ts`](../packages/modules/contacts/src/backend/jobs/registerContactsVcfExportJobRunner.ts) |
| Worker orchestration | [`services/backgroundJobWorkerService.ts`](../apps/api/src/services/backgroundJobWorkerService.ts), [`services/backgroundJobRunnerService.ts`](../apps/api/src/services/backgroundJobRunnerService.ts) |
| Export artifact store | [`services/exportArtifactService.ts`](../apps/api/src/services/exportArtifactService.ts) |

`registerModuleCsvImportRoutes(fastify, opts)` enforces, in one place for every module:

- `bodyLimit` default **2 MiB** (`bodyLimit: 2 * 1024 * 1024`).
- `canWrite(user)` RBAC before enqueue (403 `{ type: 'forbidden' }`).
- Zod `bodySchema` validation **before** the capability check (a malformed body is a 400,
  not a hidden 503).
- A fail-closed runner check (`hasBackgroundJobRunner('<moduleId>:import')`) → 503 rather
  than enqueuing a doomed job.
- **Idempotency** — explicit keys are bound to a SHA-256 digest of the operation fields;
  terminal jobs are never silently reused, and a matching failed job can be retried. A
  no-key request uses a content hash only while the original job is still active.
- **Safety limits** — `ARTIFACT_RATE_LIMIT` is applied by default (20/min, configurable via
  `RATE_LIMIT_ARTIFACT_MAX`); callers may override or disable it.
- **Duplicate policy** — shared bodies accept optional `duplicatePolicy` (`allow`/`skip`/
  `reject`) and exact `rowNumbers`; the transfer schema's `duplicateKey` (or canonical row
  equality) identifies duplicates within the request. `skip` queues duplicate diagnostics as
  source-row job errors; `reject` returns 400 before enqueueing. Multipart uploads accept the
  same policy field.
- **Preflight** — an optional `POST /import/preflight` validates rows with the manifest
  row schema without writing, so the dialog can block on per-row errors before enqueueing.
- An RFC 8785 audit event on dispatch with no client-supplied label text.

`registerModuleCsvExportRoutes(fastify, opts)` adds `canRead(user)` and trash/delete
guards and a `moduleExportAuditBodySchema` audit row, so a module cannot silently bypass
field visibility or soft-delete policy.

### 1.3 Frontend components

| Component | Path | Role |
| --- | --- | --- |
| `ModuleImportDialog` | [`components/app/ModuleImportDialog.tsx`](../packages/fe-core/src/components/ModuleImportDialog.tsx) | Generic import UI: template download, file drop, header/row/preflight errors, duplicate policy, progress, completion |
| `ModuleImportDuplicatePolicySelect` | [`components/ModuleImportDuplicatePolicySelect.tsx`](../packages/fe-core/src/components/ModuleImportDuplicatePolicySelect.tsx) | Schema-backed import duplicate policy selector |
| `StandardModuleCsvImportDialog` | [`components/app/StandardModuleCsvImportDialog.tsx`](../packages/fe-core/src/components/StandardModuleCsvImportDialog.tsx) | SSOT wiring to `useModuleCsvImportActions` |
| `ExportToolbar` / `ExportToolbarCompact` | [`components/app/ExportToolbar.tsx`](../packages/fe-core/src/components/ExportToolbar.tsx) | Column/format/scope selection; small exports inline, large via job |
| `BackgroundJobsTray` | [`components/app/BackgroundJobsTray.tsx`](../packages/fe-core/src/components/BackgroundJobsTray.tsx) | Live job progress + owned-artifact download links |
| Actions | [`lib/backgroundJobs/`](../apps/tenant-web/src/lib/backgroundJobs/) | `useModuleCsvImportActions`, `useModuleServerCsvExportActions`, `useGenericModuleExport`, per-module `startServer*` |

### 1.4 Import/export hardening (current)

- **Source-row fidelity.** Import bodies accept an optional `sourceRowOffset` (the browser
  sends `1` for a header row). `validateImportRows` returns row numbers, the import pipeline
  processes raw chunks rather than materializing all valid rows, and every module persist
  callback receives exact source row numbers instead of reconstructing them from a chunk
  offset. Transform errors use the source row too. When client-side mapping errors remove
  rows before submission, schema-backed imports now send the mapper's exact `rowNumbers`
  array; the worker remaps returned errors to those rows, and the dialog no longer maps them a
  second time. Legacy/custom bodies that omit `rowNumbers` retain the client-side map.
  `rowNumbers` are diagnostic metadata and stay out of the idempotency digest.
- **Idempotency.** `background_jobs.payload_digest` stores a SHA-256 fingerprint of the
  operation fields. Explicit keys compare that digest (surviving terminal payload clearing)
  and retry failed jobs; no-key content hashes only deduplicate an in-flight job. Browser
  import/export attempts send an explicit key and rotate it on definite outcomes but keep it
  across an ambiguous timeout. Contacts' bespoke enqueue path and the exam marks import
  route adopt the same policy. The digest includes a non-default duplicate policy, so a retry
  with the same operation matches while changing the policy requires a fresh key.
- **Diagnostics.** The detailed CSV parser detects comma/semicolon/tab dialects, decodes
  UTF-8/UTF-16 BOMs, and reports unclosed quotes or row/column/field-ceiling violations. The
  mapper reports duplicate headers as hard errors, unknown headers as warnings, and rows
  wider than the header as errors. XLSX import reads with `cellDates`, normalizes dates to
  ISO, rejects formula cells with no cached value, and warns when extra sheets are ignored.
- **Export safety.** Streamed CSV enforces `EXPORT_STREAM_MAX_ROWS` (default 500,000) and
  `EXPORT_STREAM_MAX_BYTES` (default 512 MiB) before writing; custom streamers are checked
  too. A failed stream deletes its partial storage object. Downloads get `Cache-Control:
  no-store, private`, `X-Content-Type-Options: nosniff`, and a fail-closed `VIEW` audit event
  with no client-supplied label/filename.
- **Artifact integrity and retention.** New artifacts store a SHA-256 of their content and
  return it as `X-Content-SHA256` (inline artifacts are hashed on the way in; streamed CSVs
  are hashed as chunks are written). Expired artifacts are pruned on access and by an hourly
  leader-elected sweep across every workspace, which deletes orphaned blobs after the
  registry commit. The registry keeps the 10 most recent artifacts per user while terminal
  jobs persist for 30 days. A download against an expired/pruned artifact clears the job's
  `hasDownload` flag, and a completed idempotency replay re-runs the same job row when its
  artifact is gone instead of handing back an expired result.
- **PII parity.** Export jobs carry the execution-time role catalog. Students and Faculty
  exports run their read-path sanitizers; the Student notes column follows notes clearance.
  Contacts already sanitizes its rows.
- **Localized headers and templates.** Every canonical transfer header has a stable translation
  key. Import templates and accepted header aliases follow the active UI language while English
  labels remain accepted, and export requests carry that language so the worker localizes
  manifest headers in CSV/JSON/XLSX (including transfer-backed Tasks, Examinations, Workshops,
  Question Bank and Finance exporters). The faculty department/designation catalog exports use
  their transfer schemas and the same language as their import templates. Bespoke non-manifest
  exports (message logs, receipt exports and direct calendar/matrix handlers) retain their
  existing header contracts.
- **Cooperative cancellation.** Owners can `POST /api/background-jobs/:id/cancel`. Queued
  jobs are removed from BullMQ and moved to `cancelled` immediately; running jobs receive a
  cancellation request, the worker polls every second, aborts the runner signal, and records
  `cancelled` without retrying. `cancelled` is terminal (clear-finished handles it and active
  jobs cannot be dismissed). The tray exposes cancel/cancelling/cancelled states and the
  realtime `job-cancelled` event. Cancellation is cooperative: a runner that ignores its signal
  may still finish work, but the terminal job state remains cancelled.
- **Streamed JSON/XLSX transports.** The shared export factory streams JSON and XLSX from the
  same page loaders as CSV (XLSX via ExcelJS `WorkbookWriter`), so large exports no longer
  materialise a 10,000-row grid. Streamed formats share the row/byte ceilings and partial-artifact
  cleanup. Modules declare `formats` to expose `POST /api/<module>/export` with a `format` field;
  `/export/csv` remains CSV-only. Currently enabled: Contacts, Students, Sessions, Enrollments,
  Users, Attendance, Hasanat, Faculty and Accounting. Modules without declared support have no
  `/export` route and keep their existing export contract.
- **Server-side multipart ingestion.** `POST /api/<module>/import/file` accepts one
  `.csv`/`.xlsx` file field plus optional `label`, `idempotencyKey`, `language` and
  `duplicatePolicy` fields. The
  route resolves the module's transfer schema from the shared registry, localizes accepted
  headers for the requested language, maps the file, and queues the same import job as the JSON
  route. File/header/format errors reject before enqueueing; mapping row diagnostics are returned
  alongside the queued job, and exact source row numbers travel in the worker payload so job
  errors stay aligned after validation removes rows or blank lines. Limits: 10 MB file, 500 data
  rows, 256 columns, 65,536-character fields; CSV supports UTF-8/UTF-16 BOM detection; XLSX reads
  the first sheet and rejects formulas without cached results. Modules without a registered
  transfer schema answer 503. The frontend transport helper is
  `startServerModuleCsvImportFile`; the shared dialog still uses its client-side preview flow
  until the file transport is wired into a module surface.
- **Duplicate-row policy.** Shared import bodies and multipart uploads accept an optional
  `duplicatePolicy`: `allow` (default, legacy), `skip` or `reject`. The transfer-schema SSOT can
  declare a `duplicateKey` and module default once; current natural keys are Students (GR
  number), Faculty (employee ID), Faculty departments (name), Faculty designations (department
  + name), Accounting (code), Finance (invoice number), Obligations (receipt number) and Users
  (email). Modules without a key compare canonical validated rows. `skip` keeps the first
  occurrence, queues later duplicates as source-row job errors and preserves the submitted
  total for progress; `reject` returns 400 with `duplicateRows` before enqueueing. The standard
  import dialog exposes the choice for schema-backed shared imports and sends exact row
  numbers; bespoke routes that do not use the shared helper (Contacts and exam marks) keep
  their own duplicate handling. Detection is within one submitted file/request — database
  uniqueness and upsert rules remain the module's responsibility.
- **Preflight coverage.** Every standard manifest-backed import registration supplies its
  row schema and therefore gets the shared schema preflight route. Enrollments' richer
  domain preflight (student/session/class resolution) is now the shared route's `validate`
  callback and applies the same `sourceRowOffset`; other modules currently get schema-level
  preflight and may opt into domain callbacks later.

---

## 2. Cross-cutting standards (modern best practices)

### 2.1 Data hygiene & round-trip parity

- **One config load per batch.** The worker loads tenant config/lookups once per batch
  (the `loadContactWriteContext` pattern) and runs in batch mode. Per-record broadcasts,
  cache invalidation, duplicate-scan invalidation, and derived-projection reconciliation
  are suppressed and executed once after the loop. Per-record transactions are acceptable;
  per-record config reads and live updates are not.
- **Derived rows after import.** Collect successful entity ids, then run one
  derived-state reconcile after the batch (contacts: `reconcileContactSystemTags`).
  Reserved/system-managed values in a file are filtered, never persisted as manual duplicates.
- **Export → import parity.** Every column an exporter writes must parse into a
  schema-valid import row; add a round-trip test that parses an exported file. An unknown
  key (e.g. `relationship_email`) must not 400 the whole file silently.
- **Bulk upsert semantics.** Import writes follow bulk PUT/upsert contracts
  (`mms-api-interface` §5). Never wipe or truncate missing existing rows during a batch.

### 2.2 Security & tenant isolation

- **Tenant RLS everywhere.** Transactions run under `SET LOCAL app.current_tenant`;
  job execution re-applies tenant + permission + visibility + soft-delete rules. Tenant A
  cannot read, cancel, or download Tenant B's jobs or artifacts.
- **Module access gates** (`mms-auth-security` §3). Backend: `registerModuleAccess` +
  `MODULE_ROUTE_ACTION_RULES`; frontend `TENANT_APP_ROUTE_ACCESS` + `useModuleAccess()`.
  Denials carry codes `MODULE_NOT_GRANTED | MODULE_DISABLED | PERMISSION_DENIED |
  MODULE_ACCESS_UNAVAILABLE`. Frontend visibility is never a security boundary.
- **RBAC verbs.** `canWrite` / `canRead` / `canDelete` / `canExport` / `canViewSetup`
  via `useModulePermissions(MANIFEST)`; backend preHandlers enforce authoritatively.
- **Credential redaction.** Passwords, session tokens, OTP/MFA secrets are banned from any
  import/export schema. Bulk-imported users are created `INVITED` and dispatched onboarding
  via the messaging/notification pipeline. Export the access matrix (User, Role, Scope,
  Last Login, soft-delete status) — never secrets.
- **PII masking.** Sensitive student/guardian/contact PII is masked unless the caller holds
  an explicit export clearance. Exports run the same read-path sanitizers (Students/Faculty
  via the execution-time role catalog; Contacts already does), and PII exports are logged
  before streaming. Client-supplied job labels/filenames never enter immutable audit state.
- **Formula-injection protection.** Escape `=`, `+`, `-`, `@` prefixes on untrusted text
  cells (CSV/Excel/PDF) while preserving legitimate signed numeric cells as numbers.
- **Mass-assignment of server-owned projections.** Derived/system-managed fields are
  stripped before validation and again at the write choke point; bulk attempts to edit
  reserved values are rejected with `400`.

### 2.3 Performance & streaming (`mms-performance` §1–2)

- **Stream, don't buffer.** CSV, JSON and XLSX stream through the shared export job runner;
  Excel uses ExcelJS `WorkbookWriter`; in-memory caps are enforced *inside* the generator before
  a chunk is yielded. Draining the generator and checking afterwards bounds nothing. Streamed
  formats enforce `EXPORT_STREAM_MAX_ROWS` / `EXPORT_STREAM_MAX_BYTES` (defaults 500k rows /
  512 MiB) and remove partial artifacts on failure. Direct `buildExport` callers still have a
  buffered materialization ceiling; the module routes only expose formats whose jobs stream.
- **Size gates → background:**

  | Format | Inline (FE) | Background (BullMQ) |
  | --- | --- | --- |
  | Print | any (CSS `@media print`) | — |
  | CSV | always streamed | server job streams to artifact |
  | Excel | ≤ 500 rows | > 500 rows (ExcelJS stream pipe) |
  | PDF | ≤ 200 rows (`jspdf`) | > 200 rows (headless **Typst** worker) |

- **Import offload.** Large imports (> 50 rows) dispatch as asynchronous BullMQ jobs with
  status + artifact error logs. Default batch cap `CSV_IMPORT_MAX_BATCH_DEFAULT` = 500.
- **Progress.** Import jobs report batch percentages; streamed exports report live row
  counts while the total is still unknown. Progress is persisted and pushed through
  `/api/ws` as `job-progress` events; terminal events carry `completedAt`.
- **BiDi document engine.** For Urdu Nastaliq / Arabic / Farsi PDFs, use the headless
  **Typst** compiler with native HarfBuzz shaping: Fastify → BullMQ → Typst worker →
  Redis PubSub → object store. Not jsPDF for RTL-heavy documents.

### 2.4 Audit & compliance (`mms-audit-trail`, `mms-reports-export`)

- Import dispatch and every sensitive queued operation (export, bulk delete/restore,
  import, merge, messaging, sync recovery) emit an immutable audit event. Downloading a
  queued export appends a fail-closed `VIEW` event before streaming; client-supplied
  labels/filenames are excluded from immutable audit state.
- Propagate W3C `traceparent` as `correlation_id` into audit records and APM traces
  (`AsyncLocalStorage`) to link worker execution with the request that enqueued it.
- **Audit-export attestation.** Streams of `audit_trail_events` carry the chain hash,
  published Merkle root proof, and verification status; the export itself emits an
  `action_type: 'VIEW'` on `audit_trail_events` ("auditing the auditor").
- **Data minimization.** Compliance exports strip raw decrypted PII unless requested under
  an authorized break-glass session.

### 2.5 UX, accessibility, i18n & BiDi

- Import UX is a single flow: **download template → drop file → preflight/dry-run summary
  (missing/duplicate/unknown headers, parser/encoding diagnostics, row errors, preflight
  errors) → progress → completion**. Completed partial imports offer a failed-rows CSV keyed
  by source row; browser retries reuse the attempt key across an ambiguous timeout.
- Transfer templates and exported headers follow the active UI language. Importing accepts
  both localized and canonical English headers; exports carry the enqueue-time language and the
  worker lazily loads the full AR/UR/FA pack. Every English UI key must exist in a runtime
  dictionary — asserted by the contracts test suite.
- Exports share one toolbar (columns + format + scope) and one `BackgroundJobsTray`;
  download links are shown only for artifacts owned by the current user.
- All copy and chart text go through `t()` across `en` / `ar` / `ur` / `fa`; layouts use
  logical CSS (BiDi tokens) so RTL mirrors correctly.
- Recharts is lazy-loaded via `SafeResponsiveContainer`; report/export surfaces run the
  a11y (axe) and BiDi smoke gates (see §5).

---

## 3. Module coverage

### 3.1 Implemented (schema registered)

Registry SSOT: [`moduleTransferRegistry.ts`](../packages/contracts/src/dataTransfer/registry/moduleTransferRegistry.ts).

| Module | Schema(s) | Priority | Notes |
| --- | --- | --- | --- |
| Contacts | `contactsTransferSchema` | P1 | + specialized VCF export, Google two-way sync, merge (external connectors on top of the engine) |
| Students | `studentsTransferSchema` | P1 | guardians, fee structure, custom fields |
| Faculty | `facultyTransferSchema`, `facultyDesignation…`, `facultyDepartment…` | P1 | |
| Sessions | `sessionsTransferSchema` | P1 | |
| Enrollments | `enrollmentsTransferSchema` | P1 | |
| Users | `usersTransferSchema` | P2 | secret-free; `INVITED` + onboarding dispatch |
| Question Bank | `questionBankTransferSchema` + mapping | P2 | |
| Accounting | `accountingTransferSchema` | P2 | COA, journal vouchers, subledger; fiscal locks + debit=credit |
| Finance | `financeTransferSchema` | P2 | invoices, fee collection, payment terms |
| Attendance | `attendanceTransferSchema` | P3 | + matrix formatter (color-coded cells) as an export plugin |
| Academic Calendar | `academicCalendarTransferSchema` (`attendance-calendar`) | P3 | queued import via the shared engine |
| Examinations | `examinationsTransferSchema`, `examinationsMarks…` | P3 | |
| Hasanat | `hasanatTransferSchema` | P3 | |
| Obligations | `obligationsTransferSchema` | P3 | |
| Tasks | `tasksTransferSchema` | P3 | |
| Messaging | `messagingTransferSchema` | P3 | templates |
| Workshops | `workshopsTransferSchema` | P3 | event export via the shared engine; participant import stays relational |

> **Contacts export note:** `contactsTransferSchema` is the import/template SSOT (fixed fields, round-trip
> tested). The server CSV export is **field-config-aware** — it renders custom blueprint columns and
> RLS field visibility via `buildContactsExportRows`/`filterContactExportColumnsForViewer`, which a
> static schema cannot express — so it does not route through `schema.buildExportGrid`. This is an
> intentional divergence, not a bypass: both paths share the same field whitelist + PII sanitization.
>
> **Contacts import note:** contacts import is substantively conformant to the shared engine — a queued
> `contacts:import` job with role re-check at execution, one-config-load-per-batch, post-batch
> system-tag reconciliation, an aggregate RFC-8785 audit, and digest-bound idempotency with source-row offsets. It retains a
> `{contacts}`-shaped payload and a subject-scoped `auditContact` (which the generic registrar cannot
> reproduce), so it uses a bespoke route/runner rather than `registerModuleCsvImportRoutes`.
>
> **Specialized export projections:** the Obligations receipt export, Hasanat distribution-summary
> export, and Messaging message-history export are purpose-built report projections rather than
> entity grid transfers. Their server-owned catalogs are authoritative (client-supplied labels are
> ignored), and they are not import round-trip surfaces.
>
> **Grid runner coverage is complete.** The previously-missing runners are all registered, so no
> schema'd module's `/import` or `/export/csv` route 503s for a missing runner:
> - `users:import` — bulk INVITED provisioning (no secrets, role-assignment guard).
> - `finance:export` / `finance:import` — invoice transfer (recipient-name → student id).
> - `obligations:import` — name→id resolution (donor/type/representative/currency) + wakala + ledger.
> - `attendance:import` — daily register (person/session/class name→id + policy guards).
>
> The two name-based resolvers (obligations donor, attendance person/session/class) resolve names to
> ids once per batch via the existing student/contact/session catalogs and reuse the module write
> guards, so the imports enforce the same invariants as the form/route write paths.
>
> **Platform contacts:** the apex console's contact directory uses the shared
> `platformContactsTransferSchema` for its CSV template, import parser and export. It is not
> registered as a tenant module, so its English headers stay outside tenant module coverage;
> export-only `Contact ID` and `Tags` columns are not part of the import template.

### 3.2 Genuine gaps (no transfer schema yet)

These backend modules do **not** yet have a `createModuleTransferSchema` and are the real
remaining work — not "build the engine", but *onboard these adapters*:

| Module | Gap |
| --- | --- |
| Audit (`audit`) | Export-only path exists via a dedicated audit-export route with Merkle attestation; no `ExportSpec` |
| Documents | Print-template assets (server-authoritative layouts) — not grid export |
| Notifications | Preference/template export not yet schema'd |
| Platform console | Tenant-config portability (lookups, field blueprints, notification templates) not yet JSON import/export |
| Integrations | External connectors (Google, gateways) are purpose-built sync engines, not grid transfer |
| Saved reports | Definitions are live logic (save filters/columns/aggregates), not snapshots |

### 3.3 Explicit exemptions (documented, non-grid)

These are **not** onboarding gaps — they are legitimately non-grid surfaces and stay on
purpose-built paths. Rationales recorded so a future review does not re-litigate them:

| Module | Exemption rationale |
| --- | --- |
| `audit` | Append-only, shard-hash-chained, Merkle-rooted, crypto-shredded compliance log; import would break the hash chain. Export uses the dedicated tamper-evident `/api/audit/export` route. |
| `notifications` | Ephemeral per-user in-app read-state feed; templates/preferences already live under `messaging` and are covered by `messagingTransferSchema`. |
| `platform` | Separate apex console (not a tenant module). Any future tenant-config transfer is a singleton JSON snapshot — use the shared `jsonSerializer`, not a grid schema. |
| `documents` | Server-authoritative nested print-template layout/asset blobs (compare-and-set persistence), not tabular rows. |
| `integrations` | External two-way sync (Google Contacts OAuth, email/SMS/WhatsApp gateways); import/export would be meaningless and would leak credentials. |
| `savedReports` | Heterogeneous per-category `filters` JSON + live report-definition logic; CSV round-trip is lossy. Save logic, not snapshots. |

---

## 4. Adding a new module adapter (the recipe)

1. **Schema (SSOT).** Add `packages/contracts/src/dataTransfer/schemas/<module>TransferSchema.ts`
   using `createModuleTransferSchema({ moduleId, entityNounPlural, defaultFilename, fields,
   filterColumns })`. Give each importable field its `validate` Zod shape and mark computed
   columns `transfer: "export-only"`; the factory derives `importRowSchema`, mappings, and
   templates from that one catalog. Declare a `duplicateKey` (and optional default
   `duplicatePolicy`) when the module has a natural identity; otherwise imports fall back to
   canonical row equality. Export it from `schemas/index.ts` and register via
   `registerModuleTransferSchema`.
2. **Backend routes.** Call the `@mms/be-core` `registerModuleCsvImportRoutes` (POST `/import`)
   and `registerModuleCsvExportRoutes` (POST `/export/csv`) with `canWrite`/`canRead`,
   `bodySchema`, `moduleId`, `defaultLabel`, `entityNoun`, and audit action prefixes. Pass the
   module's `preflight.rowSchema` to expose the dry-run endpoint; both helpers apply the
   artifact rate limit by default. Resolve export columns from the server catalog, not from
   client-supplied labels.
3. **Runners.** Register the import/export job runners under stable keys
   `<moduleId>:import` / `<moduleId>:export`; run in tenant context, re-apply permission +
   soft-delete + visibility, stream output, and store artifacts via `exportArtifactService`.
4. **Frontend.** Mount `StandardModuleCsvImportDialog` (or `useModuleCsvImportActions`)
   and the shared `ExportToolbar`/`BackgroundJobsTray`. Pass `preflightPath` for the module's
   shared preflight route unless it has a documented bespoke preflight, and wire `onSuccess`
   to invalidate the module's TanStack Query caches. Schema-backed shared imports expose the
   duplicate policy selector automatically; pass `supportsImportPolicy={false}` only for a
   bespoke body that does not accept `rowNumbers`/`duplicatePolicy`.
5. **Round-trip test.** Parse an exported file and assert it re-imports cleanly.
6. **Module access gate.** Classify the new routes in `moduleAccessCoverage.test.ts` and,
   for app-shell surfaces, `TENANT_APP_ROUTE_ACCESS`.

---

## 5. Verification gates

- **Tenant/security:** cross-tenant isolation tests (Tenant A cannot read/cancel/download
  Tenant B's job or artifact); route security-matrix + `moduleAccessCoverage.test.ts`.
- **Round-trip:** import a freshly exported file and assert schema validity
  (`pnpm --filter mms-backend test src/__tests__/moduleCsvImport.test.ts`).
- **UI/a11y/BiDi:** axe smoke, focus-return, touch-target floors; BiDi class checks;
  Playwright E2E covering template download, dry-run error display, and async export
  completion (template download → tray → download).
- **Data-transfer invariants:** field-whitelist stripping, 1:1 header symmetry for
  bidirectional fields, streaming caps enforced inside generators, formula-injection
  escaping, soft-delete manifest compliance (`reportsIncludeDeleted` /
  `exportsIncludeDeleted`), source-row numbering, digest-based idempotency, duplicate-policy
  diagnostics, parser dialect and encoding diagnostics, download headers/audit, and export
  PII sanitizer parity.
- **One orchestration implementation:** `pnpm run check:transfer-ssot` rejects a second
  route/import-service implementation outside `@mms/be-core`.
- **Ratchet commands:** `pnpm typecheck` · `pnpm lint` · `pnpm run check:transfer-ssot`.

---

## 6. Notes on naming vs. the legacy draft

| Legacy draft term | Actual MMS term |
| --- | --- |
| "Data Transfer Engine" (target) | `@mms/contracts` dataTransfer namespace + `@mms/be-core` route/job helpers (shipped) |
| `ModuleTransferAdapter` | `createModuleTransferSchema` → `ModuleTransferSchema` + `ModuleTransferConfig` |
| `TransferJobStatus` (9 states) | `BackgroundJobStatus` = `pending | running | completed | failed` |
| Calendar / Academic Catalog modules | legacy (`calendarImportSchemas.test.ts`, `academicCatalogRoutes.integration.test.ts` are orphaned tests under `apps/backend/src/__tests__/`); catalog is now faculty catalog + question bank |
| "chunked transactional execution, 250–500 rows/tx" | `runImportPipeline` chunks via `persist` callback; default batch cap 500 |
