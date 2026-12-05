---
description: Client-server REST interface contracts, apiClient fetch wrappers, Fastify handlers, and error shapes
paths:
  - "apps/tenant-web/src/lib/apiClient*"
  - "apps/api/src/routes/**/*.ts"
  - "apps/api/src/services/**/*.ts"
  - "packages/modules/contacts/src/backend/**/*.ts"
  - "packages/modules/students/src/**/*.ts"
  - "packages/modules/faculty/src/**/*.ts"
  - "packages/modules/billing/src/backend/**/*.ts"
  - "packages/modules/accounting/src/backend/**/*.ts"
  - "apps/api/src/lib/**/*.ts"
  - "apps/api/src/middleware/**/*.ts"
  - "apps/api/src/app.ts"
  - "packages/contracts/src/**/apiSchemas.ts"
---

# MMS API & Communications Interface

**Workflow skills:** FE shell/`apiClient` → `mms-frontend` · Fastify routes/`inject()` → `mms-backend-api` · CSRF/cookies → `mms-backend-security`.

## 1. Client-Server Communication Flow
- **Sanctioned Clients:** All frontend API calls must use `apiClient` (`apiFetch` / `apiJson`) or `@ts-rest/react-query` contracts (`initTsrReactQuery`). Ban `axios`, `node-fetch`, and ad-hoc client socket connections (use `@/lib/tenantWebSocket` / `connectTenantDatabaseSocket` and `@fastify/websocket`).
- **Credentials & Cancellation:** Always include `credentials: 'include'`. Pass TanStack Query `signal` to `apiFetch`; composite signals via `AbortSignal.any([signal, AbortSignal.timeout(ms)])`. Fastify handlers propagate `request.raw.signal` to abort downstream DB operations on client disconnect.
- **Contract Boundary (SSOT):** Define DTOs in `packages/contracts/src/contracts/*` using Zod (`parseRequest` / `@ts-rest`). Never enable parallel Fastify JSON-Schema validation.
- **Read/Write DTO Parity:** A request-body schema must accept exactly the shape the read path emits — the repository mapper output, child rows included. Prove it with a round-trip test that feeds a mapper-produced fixture through the write DTO. `@ts-rest` validates requests but not responses (`responseValidation` is off), so a strict nested row that rejects hydrated keys fails silently as a 400 on every edit while the suite stays green.
- **Purpose-Built Response DTOs:** Never hand a consuming module the owner's full page/read schema. Define a lean response schema and map at the boundary (e.g. recipients → `{id,name,phone,email}`); changing an internal response shape updates every consumer (contract → hook → component → tests) in the same change. Consumer tests are the de-facto response contract because `responseValidation` is off.
- **Server-Owned Projections:** A read projection may include server-owned metadata (derived tags, source/key/archived). Accept it on the write DTO only to strip it in preprocess; never persist it. Bulk endpoints that try to edit reserved/derived values return `400 validation_error` (`mms-data-layer.md` §9).
- **Distributed Tracing:** Frontend generates W3C `traceparent` (v00); Fastify extracts into `tenantStorage` (`AsyncLocalStorage`) and echoes `traceparent` + `x-request-id` headers.

## 2. Fastify Router & Layering
- **Layer Hierarchy:** Route router (`routes/**`) → Use Case (`{module}/use-cases/**`, pure DI) → Repository Interface (`{module}/repository/**`) → Drizzle Adapter. Route files must never import `db/repositories` or `drizzle-orm` directly (`check:backend-boundaries`).
- **Streaming & Request Budgets:** Enforce `bodyLimit` and `requestTimeout`. Never buffer large uploads or datasets (`Buffer.concat` banned); stream uploads via `@fastify/multipart` and exports via `node:stream` (`mms-performance.md`).
- **Outbound HTTP:** External backend fetches must enforce `AbortSignal.timeout(ms)`.
- **Batch Writers:** Preload tenant config once per batch and suppress per-record side effects; after the loop run exactly one broadcast/cache/scan invalidation and one derived-projection reconcile. Per-record reconciliation inside a batch is an N+1 write path.

## 3. Auth Middleware & Isolation
- Enforce `authenticateTenant` or `authenticatePlatform`. Raw `jwtVerify()` calls inside route handlers are banned (`mms-auth-security.md`).

## 4. API Error Payloads & Status Codes
- **Uniform Error Envelope:** `{ "type": string, "message": string, "details": object }`.
- **Classifications:** `auth_required` (401), `session_revoked` (401), `forbidden` (403), `not_found` (404), `timeout` (408), `conflict` (409), `validation_error` (422 for request-body/Zod faults; **400** for domain uniqueness conflicts surfaced on restore — `mms-data-layer.md` §6.10), `rate_limit_exceeded` (429), `server_error` (500). Auth/tenant-specific types extend this list: `mms-auth-security.md` §1 (`session_revoked`) and §3 (module denials `MODULE_NOT_GRANTED` / `MODULE_DISABLED` / `PERMISSION_DENIED` / `MODULE_ACCESS_UNAVAILABLE`, sent as `403 { type: 'forbidden', code, moduleId }`). Platform routes map against `@mms/contracts` `PLATFORM_API_ERROR_TYPES`.
- **Exception Masking:** Never leak raw database errors, SQL syntax, or stack traces in production. Tenant UI maps `type` via `t('errors.{type}')`.
- **Domain-Error Mapping in Shared Helpers:** Generic route helpers (e.g. `registerWidgetAggregatesRoute` in `lib/crudQueryRoutes.ts`) must call `sendIfHttpDomainError(reply, err)` before `sendDatabaseError`. Otherwise a `ValidationError` thrown by a repository is flattened into a 500 and the client cannot fix the request.
- **Server-Owned Fields:** Strip `createdBy` / `updatedBy` / `createdAt` (and every soft-delete/restore column) before validating a write body; the server stamps attribution from the session (`mms-data-layer.md` §5).

## 5. Bulk PUT & Collection Semantics
- **Upsert Semantics:** Workspace bulk writes (`PUT` with arrays) must upsert by composite tenant key (`bulkSave` + `conflictTarget`); never wipe rows missing from client payload (`replaceForWorkspace` banned on API paths).
- **ID Lists:** Use shared `bulkIdsBodySchema` (`.max(500)`). Await mutation resolution before closing modals.

## 6. Pagination, Idempotency & Concurrency
- **Pagination:** Clients send `page` and `limit` (default 25, max 100 via `baseListQuerySchema`). Unbounded list dumps (`loadAllFn`) are banned.
- **HTTP Caching:** Emit weak `ETag` and `Cache-Control: private, no-cache` on idempotent GETs; return `304 Not Modified` on `If-None-Match`.
- **Idempotency Standard:** State-changing POSTs accept `Idempotency-Key` bound to SHA-256 canonical body digest in Redis (24h TTL). Replays return `Idempotency-Replay: true`; payload mismatches reject with `409 Conflict`.
- **Optimistic Concurrency:** Contested single-row updates echo the version the client read, compare-and-set it atomically, and return `409 Conflict` when it no longer matches. The client keeps its draft and offers an explicit reload; silent overwrite and read-then-write checks are banned.
- **OCC Token Transport:** The token is the value the client actually read — a body field (`expectedUpdatedAt`) or an explicit request header (contacts: `x-expected-updated-at`). Never reuse the payload's regenerated `updatedAt`, and never ship the check without a route/integration test asserting the 409.
- **Self-Service Writes:** An own-record write path (e.g. `PUT /api/contacts/:id` when the id is the caller's linked contact) validates against the profile DTO whitelist (`ownContactPatchBodySchema` / `OWN_CONTACT_PATCH_KEYS`), not the module write DTO. Fields outside the whitelist (relationships, bank details, attachments, classification) require the module write permission, and the carve-out skips peer-graph side effects (`mms-auth-security.md` §3).
- **Document-template example:** `GET /api/templates/:key` returns `{ template, updatedAt }`; `PUT` accepts `expectedUpdatedAt` (`null` = insert-only); the repository uses `onConflictDoNothing` or `WHERE updated_at = expected`; a zero-row result is 409. See `mms-document-templates.md`.

## 7. Soft-Delete & Restore REST Contracts
- **Endpoints & Router Wiring:** `DELETE /:id` (soft-delete), `POST /:id/restore` (restore), `POST /bulk-delete`, `POST /bulk-restore`, `GET /?includeDeleted=true` (trash list). Isolate soft-delete and restore routes in dedicated `<module>SoftDeleteRoutes.ts` plugins (Contacts gold standard).
- **CRUD & Bulk Factories:** Single restore endpoint uses `registerResourceRoutes(fastify, { collection, schema, restoreFn, onAfterRestore, buildRestoreResponse, mapRestoreError, canDelete })`. Bulk operations use `registerSoftDeletableBulkTrashRoutes(fastify, { collection, bulkBodySchema: bulkIdsBodySchema, canDelete, bulkDeleteFn, bulkRestoreFn, onAfterBulkDelete, onAfterBulkRestore })`.
- **Restore Sanitization & Error Taxonomy:** `buildRestoreResponse` sanitizes restored entity attributes for the requesting user (`sanitizeOneForUser`). `mapRestoreError` translates domain uniqueness conflicts to HTTP 400 (`type: 'validation_error'`) with structured field errors, while database race conditions trap PostgreSQL error `23505` (`isUniqueViolation`) and map to `409 Conflict`.
- **Read Semantics & Protection:** Standard reads append `isNull(table.deletedAt)`. Detail reads with `?includeDeleted=true` require `canDeleteCollection`. Parse `includeDeleted` with `isQueryFlagTrue()`. Write schemas must strip or reject client soft-delete fields.
- **Audit Logging:** Every single or bulk soft-delete or restore operation emits transactional audit logs (`onAfterRestore`, `onAfterBulkDelete` with reason, `onAfterBulkRestore`).

## 8. Versioning, Deprecation & Contract Discipline
- **Additive by Default:** No `/v2` URL prefixes. Contract changes must be additive and land in the same commit across `@mms/contracts`, Fastify, and React.
- **Deprecation:** Mark deprecated fields in `@mms/contracts` before removal in a subsequent release. Never repurpose existing field names.
- **Response Shape Changes:** An internal response-shape change is breaking for every consumer; update the contract, hook, component, and tests in the same change. There is no response validation to catch a stale consumer for you.

