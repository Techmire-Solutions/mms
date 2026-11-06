# Sessions Module — Use-Case & Service Review (2026-11-06)

| Field | Value |
| --- | --- |
| Tree | `77efb2b00` (`main`; the schema-review doc from the same day is still uncommitted) |
| Companion | [Sessions schema & persistence review](./sessions-schema-review-2026-11-06.md) |
| Runtime | Node 24 · Fastify 5 · `@ts-rest` contracts · PostgreSQL 16 + FORCE RLS |
| Method | Routes → use cases → ports/adapters → Drizzle repositories → shared DTOs/policies; contracts; tests; CI role wiring. Read-only; no runtime, DB or test execution |
| Change set | Documentation only — no production code, schema, migration, test or config change |

**Scope note.** Findings are proven from code, contracts, tests and CI wiring. No production database was inspected; statements about RLS follow from the migration policy plus the documented runtime role (`mms_app`, `NOBYPASSRLS`). Where a defect only manifests under a non-bypass role, that is called out explicitly.

## 1. Verdict

**At risk — 1 Critical, 9 High, 14 Medium.**

The transport layer itself is not the problem: sessions routes are thin, permission-gated, `authenticateTenant`-guarded, and free of SQL. The domain layer is pierced in three directions instead:

1. **Soft-delete visibility is never enabled in the sessions repositories**, so restore, bulk-restore, trash listing and trash export cannot see archived rows under the production RLS role. This is a production-only failure masked by dev/CI connecting as `postgres` (**UCS-01**).
2. **Clean Architecture is nominal**: ports are `typeof` the concrete adapters, use cases import adapters directly, and the section/staff/role/catalog rules live inside `db/repositories/*`, while several use-case modules are pass-through re-exports (**UCS-10**).
3. **Transaction ownership is split**: the transport opens `withTenant` for core CRUD/bulk, the use cases open it for lifecycle/sections/completion — so correctness depends on which entry point was used, and every non-HTTP caller loses atomicity (**UCS-09**).

The remaining High findings are logic/atomicity defects: the create response drops the OCC token (**UCS-02**), the aggregate upsert rewrites the soft-delete sextuple (**UCS-03**), bulk status applies cancellation effects to sessions it did not update (**UCS-04**), rollover start can leave a run permanently `queued` and block all future rollovers (**UCS-05**), the rollover job is a multi-transaction saga with replica reads and a retry path that skips staff/calendar (**UCS-06**), lifecycle mutations are read-then-write without a lock (**UCS-07**), and session cancel claims atomic billing while settlement swallows failures and enrollment withdrawals are never audited (**UCS-08**).

| Area | Verdict |
| --- | --- |
| Transport thinness / SQL in routes | ✅ no SQL or direct repository imports (one pass-through import, V4); `withTenant` only |
| Contract validation (core routes) | ✅ strict Zod DTOs, client audit/soft-delete stripped |
| Contract validation (import job) | ❌ bypassed with `as never` |
| Use-case transaction ownership | ⚠️ split between route and use case |
| Multi-entity atomicity | ⚠️ best-in-class for cancel/section ops *when called from the owning use case*; broken for rollover/import |
| RLS soft-delete visibility | ❌ restore/trash dead under `mms_app` |
| OCC on aggregate writes | ⚠️ repo predicate exists but token can be absent; lifecycle paths bypass it |
| Domain rules placement | ❌ inside persistence adapters |
| Error taxonomy | ⚠️ inconsistent (`HttpDomainError` vs bare `Error`+`statusCode`; contract gaps) |
| Audit / outbox | ⚠️ sessions covered; enrollment side effects and setup writes are not |

## 2. Clean Architecture assessment

### 2.1 Current layer map

| Layer | Files | What it actually contains | Verdict |
| --- | --- | --- | --- |
| Transport | `routes/tenant/sessions.ts` + 8 routers/handlers | Auth, module gate, permission checks, **transaction ownership for core CRUD/bulk**, setup orchestration + audit | ⚠️ too much for core CRUD; setup is orchestration |
| Use cases | `sessions/use-cases/*` | Lifecycle, lock policy, section ops, completion, rollover, **transactions for those paths** | ⚠️ uneven; `sectionStaffUseCases` is a pass-through |
| Ports | `sessions/repository/*` interfaces | `SessionsRepository` is hand-written; academic/completion/rollover ports are `typeof import(concrete adapter)` | ❌ dependency inversion inverted |
| Adapters / persistence | `db/repositories/session*.ts`, `section*.ts`, `academicCatalogRepository.ts`, `registrationLinkRepository.ts` | Queries **and domain invariants** (single-holder staff, section writability, capacity, catalog name/refs, link caps) | ❌ domain rules in the DB layer |
| Shared rules | `packages/shared/src/sessions/**` | Lifecycle, edit policy, eligibility, rollover plan inputs, DTOs | ✅ good, reused by client and server |

### 2.2 Violations

- **V1 — Nominal ports.** `sessions/repository/sessionsAcademicRepository.ts:1-9` declares each member as `typeof import(...)` of the concrete module; `sessionCompletionRepository.ts:1-10` and `sessionRolloverRepository.ts:1-10` do the same. The interface cannot be satisfied by a fake that does not mirror the Drizzle signatures, and any adapter signature change silently changes the port. Only `SessionsRepository` (`sessionsRepository.ts:18-68`) is a real contract.
- **V2 — Adapters imported directly into use cases.** `sessionsUseCases.ts:2`, `sessionLifecycleOpsUseCases.ts:14-15`, `sessionLockGuard.ts:10`, `sessionCompletionUseCases.ts:8-9`, `sessionRolloverUseCases.ts:11-13`, `academicCatalogUseCases.ts:3`, `registrationLinkUseCases.ts:6`, `teacherSectionScope.ts:2`, `sectionStaffUseCases.ts:1`. Only `createSessionsUseCases(repo)` supports injection; everything else is module-mock-tested.
- **V3 — Domain rules in persistence adapters.** Section writability/read-only/capacity/seat math (`db/repositories/sectionOperationsRepository.ts:69-272`), single-holder staff replacement and effective dates (`sectionStaffRepository.ts:72-203`), student-role membership (`sectionStudentRolesRepository.ts:42-134`), catalog reference guards/name availability/restore (`academicCatalogRepository.ts`), and link slug/window/cap behaviour (`registrationLinkRepository.ts`) all throw `ValidationError`/`ConflictError` from the DB layer. The use cases duplicate a subset of these checks before opening the transaction (`sectionOperationsUseCases.ts:55-100` vs `sectionOperationsRepository.ts:136-186`).
- **V4 — Pass-through use-case module.** `sessions/use-cases/sectionStaffUseCases.ts:3-9` re-exports six repository functions, and `routes/tenant/sessions/sessionSectionsRouter.ts:9-16` imports them, so the route calls the persistence adapter through a file that adds nothing. Business invariants have no domain-layer owner.
- **V5 — God-port and duplicate reads.** `SessionsAcademicRepository` (`sessionsAcademicRepository.ts:15-37`) mixes catalogs, registration links, sections, staff, student roles, workspace timezone, teacher scope and activity — 20 members over 10 stores, violating interface segregation. `findSessionById` is exposed by both `SessionsRepository` and `SessionsAcademicRepository`, so two ports can return different shapes/visibility for the same entity.
- **V6 — Boundary leaks.** `sessionsUseCases.ts:69-72` dynamically imports `db/repositories/facultyRepository.js` from inside the domain layer; `services/sessionService.ts:1-22` is a legacy facade re-exporting the use-case module (consumed by `sessionsExportService.ts:22` and `dashboardSummaryService.ts:19`); `routes/tenant/sessions/sessionSetupContractHandlers.ts:105-185,212-240` normalizes/validates preferences and audits them in the transport layer; `academicCatalogRouter.ts:29-37` re-implements `handleContractError`'s status mapping.

## 3. Validation, invariants and write context

### 3.1 Validation matrix

| Surface | Route/contract | Use case | Persistence | Verdict |
| --- | --- | --- | --- | --- |
| Create/update session | `sessionCreateBodySchema`/`sessionUpdateBodySchema` (strict, strips audit + soft-delete) | `sessionRecordSchema.parse` on merge, branch rules, date range | DB FKs/CHECKs | ✅ solid |
| Bulk status | bounded ids (≤500) + lifecycle enum | transition filter | no lock | ⚠️ race only |
| Lifecycle cancel/postpone | strict body | parse again, state/target checks | no lock | ⚠️ race only |
| Sections/staff/roles | strict bodies | pre-checks duplicated | adapter re-checks under lock | ⚠️ duplicated rules |
| Catalogs/links | strict bodies | link window/cap | adapter re-validates | ✅ |
| Import (`sessions:import`) | CSV schema | `as never` cast bypasses the session DTO; minimal coercion | DB | ❌ validation bypass |
| Setup preferences/field config | `z.record(z.string(), z.unknown())` | normalization in the **route** | blind upsert | ❌ weak/transport-level |
| Currency | free `z.string()` (`packages/shared/src/sessions/sessionTypes.ts:161`) | none | no CHECK | ❌ unsupported codes accepted (`finance` rejects them later) |

### 3.2 Business invariants — where they live and where they leak

- Lifecycle transitions and edit locks are correctly centralized in `@mms/shared` (`sessionLifecycle.ts:4-58,80-138`) and applied in `sessionLockGuard.ts:40-56`. ✅
- Date ordering is checked **only when both dates exist** (`sessionLockGuard.ts:59-67`); the DB has no date-order CHECK (see companion SES-15), so a session can hold a completed status with no dates. ⚠️
- Rollover class-map invariants are weak: `classMap` defaults to `[]` and `promotionOutcomeFor` maps every unmapped student to **graduate** (`packages/shared/src/sessions/sessionRollover.ts:44-49,106-116`); `assertClassMap` only checks membership (`sessionRolloverUseCases.ts:36-42`); `preview` skips the promotable-status check that `start` enforces; the plan ignores the class's `ageCalculationDate` (`sessionRolloverPlan.ts:42-53`). ⚠️
- Section merge/split read the roster from a read replica, then re-check under an advisory lock in the adapter (`sectionOperationsRepository.ts:142-186`) — correct outcome, duplicated rules. ✅ logic / ❌ placement.
- Session-level faculty are not checked for archived status (only class-level faculty ids are, `sessionsUseCases.ts:61-84,125`), while `session_faculty` is written from the payload (`sessionRepositoryPersist.ts:113-125`). ⚠️ (also SES-19 in the schema review).
- Teacher row scope treats `sessions.delete` as "coordinator" and **any user without a faculty link as unrestricted** (`teacherSectionScope.ts:6-7,21-33,49-57`): a staff user holding an attendance-write permission but no faculty record can mark any class. ⚠️ authorization invariant.

### 3.3 Write context

- **Tenant context** is consistent for HTTP: `authenticateTenant` binds the same subdomain that `request.tenant.id` carries (`middleware/authenticate.ts:54,277`) and the routes pass it to `withTenant`. But use cases mix styles — `sessionsUseCases` reads ambient `getRequestTenant()` (`:93,115,173,189,209,229`) while lifecycle/section/completion accept an explicit `tenant` argument. Any future caller that does not run inside a request context silently no-ops (`return false`/`[]`).
- **Actor context** is correct on HTTP (`bindRequestUserId`, `middleware/authenticate.ts:279`) and `recordModernAuditEvent` falls back to it (`services/auditTrailService.ts:176`). It is **not** correct for background work: `runWithTenant` binds only the tenant (`lib/tenantContext.ts:34-36`), so the rollover job's `saveSession` and the import job's create audit rows attribute the write to **`system`**, even though the job context carries the initiating `userId` (`sessionRolloverJob.ts:120-121`; `sessionImportJob.ts:29-44`). The `app.current_user_id` GUC is likewise empty for those transactions.
- **Server-owned fields** are correctly stripped at the DTO boundary (`stripClientAuditFields` + `stripSessionClientSoftDeleteFields` in `schemas/sessions.dto.ts`) and re-stamped in the write choke point. ✅ Client cannot choose who wrote a row.
- **Audit state** is one-sided: session updates/deletes/restores write only `newState` (`sessionRepositoryPersist.ts:131-138`; `sessionCascadeEvents.ts:42-54`), so the audit chain cannot reconstruct the before-value (§5.1 `old_state`). ⚠️

### 3.4 Uncovered edge cases

1. Restore of an archived session under FORCE RLS (never exercised in tests; mocked route tests and superuser DB tests cannot see it).
2. Create → immediate edit: no OCC token in the create response.
3. Two concurrent edits when the client omits `x-expected-updated-at` (optional header).
4. Concurrent archive vs. update: the upsert can clear the soft-delete columns from a stale record.
5. Bulk status where a session is deleted between the status read and the write: its enrollments are still ended.
6. Cancel/postpone racing a status change (read-then-write, no lock).
7. Rollover: enqueue failure after the run row commits; job crash after the target session commit but before the run pointer; retry with replica lag; calendar/staff copy failing after the early-return path on retry.
8. Rollover with `classMap: []` or a partial map: silent mass graduation.
9. Import rows with invalid currency / invalid dates collapse to defaults (`Number(...)||0`, `""`).
10. Session cancel with an invoice-cancel failure: success response, invoice left active (pushed into `review` by the catch).
11. Long session cancel (hundreds of enrollments) inside one statement-timeout-bound transaction.
12. Setup save where the audit append fails: write persists, no audit row, response still 200.

## 4. Error-handling consistency

| Site | Thrown | Mapped | Contract | Verdict |
| --- | --- | --- | --- | --- |
| `SessionLockedError` (`sessionLockGuard.ts:25-33`) | `HttpDomainError` 409 `session_locked` | `handleContractError` preserves `type` | lifecycle contract declares 409; core contract does not | ⚠️ |
| `ConflictError`/`NotFoundError`/`ValidationError` | typed domain errors | preserved | core update/delete/restore declare `z.unknown()` and no 409 (`contracts/sessions.contract.ts:125-162`) | ⚠️ |
| Archived faculty (`sessionsUseCases.ts:76-82`) | bare `Error` + `statusCode = 400` | `handleContractError.ts:63-75` returns `type: "error"` (not `validation_error`) | 400 | ⚠️ taxonomy |
| Import row failure (`sessionImportJob.ts:46-52`) | any error | message copied verbatim into the job artifact | n/a | ❌ leaks internals/DB text |
| Delete/restore returning `false` (`sessionContractRouter.ts:179-184,206-211`) | — | ignored; route always answers 200 | 200 | ❌ false success |
| Restore (`sessionsUseCases.ts:188-203`) | `NotFoundError` | no `mapRestoreError` / `23505 → 409` translation | 200/404 | ⚠️ will regress when uniqueness lands (SES-24) |
| Fallbacks | — | mix `server_error` (`sessionLifecycleOpsRouter.ts:19-20`, `sessionCompletionRouter.ts:19-20`) and `database_error` (`sessionContractRouter.ts:118-122`, `sessionBulkContractHandlers.ts:38,65,91`) | both declared | ⚠️ inconsistent |
| `academicCatalogRouter.ts:29-37` | `HttpDomainError` | custom mapper duplicating `handleContractError` | — | ⚠️ DRY |

## 5. Transactional boundaries

| Operation | Transaction owner | DB writes in one tx | Non-transactional side effects | Failure state |
| --- | --- | --- | --- | --- |
| create | **route** (`sessionContractRouter.ts:73-77`) | session + faculty + classes + children + audit | WS/cache inside tx | OK DB; broadcast precedes commit |
| update | **route** (`:146-150`) | aggregate + audit + cancellation effects | WS/cache inside tx | OK DB; lost update without token |
| delete / restore | **route** (`:179-183`, `:206-210`) | session + enrollment cascade + audit/outbox | WS/cache inside tx | restore dead under RLS |
| bulk delete / restore | **route** (`sessionBulkContractHandlers.ts:24-33,83-87`) | batch update + cascade + audit/outbox | WS/cache inside tx | restore dead under RLS |
| bulk status | **route** (`sessionBulkContractHandlers.ts:56-60`) | status read + write + enrollment ends + audit | WS/cache inside tx | effects on non-updated ids |
| cancel / postpone | **use case** (`sessionLifecycleOpsUseCases.ts:63,105`) | status + enrollments + invoices + audit | WS/cache inside tx | settlement failures swallowed |
| section merge/split/close | **use case** (`sectionOperationsUseCases.ts:60,108,153`) | placements + enrollments + section + audit | WS/cache inside tx | OK (advisory lock + re-check) |
| completion evaluate/issue | **use case** (`sessionCompletionUseCases.ts:59,79`) | enrollments + audit | WS/cache inside tx | OK |
| catalog save/remove/restore | **repository** | row + audit (outbox on delete/restore) | cache/WS after commit ✅ | OK |
| registration link save/remove | **repository** | row | cache/WS after commit ✅ | OK |
| setup field config/prefs | **repository** | JSON row | audit outside tx (best-effort) | write without audit |
| rollover start | **use case** | run row; jobId update (separate tx) | **queue dispatch between commits** | stuck `queued` run |
| rollover job | **none (saga)** | target save; run pointer; staff; calendar; carry; N closes | progress writes per row | partial state on crash; retry gap |
| import | **per row** | one session per tx | progress per row | partial import (by design) |

Two structural conclusions:

1. **Atomicity depends on the caller.** `cancel`, sections and completion are atomic because the use case owns `withTenant`; create/update/delete are atomic only because the route wraps them. `sessionsUseCases.createSession` called outside a request transaction (import, script, future consumer) runs the id lookup and the write in separate transactions — the read may hit the replica and the pre-write `findSessionById`/`validateActiveFacultyForeignKeys` can be stale.
2. **Side effects are emitted before commit.** Cache invalidation and WS broadcasts run inside the transaction (`sessionsUseCases.ts:150-151,183-185,199-201`; `sessionLifecycleOpsUseCases.ts:88-89`; `sessionCompletionUseCases.ts:67-68`), so a concurrent reader can repopulate the cache with the pre-commit row for the full TTL. The repo already documents the correct pattern for this window (`services/dashboardPreferencesService.ts:19-32`).

## 6. Findings

### Critical

#### UCS-01 — Session trash, restore and trash export are dead under FORCE RLS

**Evidence.** The sessions RLS policy hides archived rows unless `app.include_deleted = 'true'` (`0108_soft_delete_schema_rls_and_triggers.sql:366-384`). Production runs as `mms_app` `NOSUPERUSER NOBYPASSRLS` (`scripts/provisionRlsRole.ts:116,121`; `db/rlsRoleGuard.ts` enforces `strict` in production). The restore/trash paths never enable it — the only `include_deleted` toggle in the module is the class-reference probe (`sessionClassReferenceGuard.ts:16,20`):

- restore: select/update both `isNotNull(deletedAt)` (`db/repositories/sessionRepositoryCascade.ts:98-128`);
- bulk restore: `sessionRepositoryCascadeBulk.ts:83-101`;
- trash list: the filter only adds `isNotNull` (`sessionRepositoryList.ts:92-96`);
- `GET /:id?includeDeleted=true`: `findSessionById` has no archived visibility (`sessionRepositoryQueries.ts:69-102`).

Working precedents in the same repo: catalogs call `enableIncludeDeleted(tx)` in `list`/`restore` (`academicCatalogRepository.ts:114,248`), the generic CRUD read/bulk helpers `SET LOCAL app.include_deleted` (`lib/crudResourceRoutes.ts:121-126`, `lib/crudBulkRouteHelpers.ts:159-165`), and Students enable it at the use-case boundary (`students/use-cases/studentRestoreUseCases.ts:35-43,109-120`). `lib/softDeleteHelpers.ts:32-72` even exports the scoped helper.

**Impact.** `POST /:id/restore` → 404, bulk restore → `succeeded: 0`, trash tab and trash CSV export → empty, and the “already archived” error branch is unreachable because the follow-up lookup cannot see the row. This is a **production-only** failure: `test:db` runs as `postgres` (`.github/workflows/ci.yml:721`) and the role-aware RLS suite has no sessions coverage; the sessions soft-delete route tests mock the use cases (`__tests__/sessionsSoftDelete.integration.test.ts`).

**Fix.** In `restoreSessionWithCascade`, `bulkRestoreSessions`, the `includeDeleted` list path and the `includeDeleted` get path, call `enableIncludeDeleted(tx)` inside the tenant transaction (or `withIncludeDeletedScope`); expose `includeDeleted` through the read port so callers cannot forget it. Add a DB test that runs as `mms_app` (or `SET ROLE mms_app`) and asserts: archived row invisible by default, visible under the flag, restore round-trip works.

### High

#### UCS-02 — Create response drops the authoritative `updatedAt`, so the first edit has no OCC token

**Evidence.** `saveSession` returns the ISO timestamp it wrote (`db/repositories/sessionRepositoryPersist.ts:139`), but the generic service discards the return value (`services/genericRelationalService.ts:62-68`) and the sessions facade's `save` closure ignores it (`sessionsUseCases.ts:51-53`). `POST /api/sessions` therefore returns the parsed input, whose `updatedAt` is absent when the client did not send one. The contract makes it optional, the frontend sends `x-expected-updated-at` only when truthy (`apps/frontend/src/tenant/features/sessions/hooks/useSessionMutations.ts:50-59`), and after create it keeps the created object as the detail session (`sessionsPageControllerActions.ts:62-66`).

**Impact.** Create → immediately edit is the one flow where the OCC header is guaranteed absent; two writers in that window silently overwrite each other (the whole-aggregate save replaces classes/fees). It also means `updatedAt` in the create response is not server truth.

**Fix.** Return the DB-written token from the create path (`saveSession` already returns it — stop discarding it; or `RETURNING updated_at`), and have the facade merge it into the response record. Add a route/contract test that asserts `session.updatedAt` is present after create and that an immediate stale `PUT` returns 409.

#### UCS-03 — The aggregate upsert rewrites the soft-delete sextuple from a stale snapshot

**Evidence.** `sessionWriteValues` spreads `mapAuditToInsert(record)` (`db/repositories/sessionRepositoryPersist.ts:28-45`; `repositoryMappers.ts:93-113` sets `deletedAt`, `deletedBy`, `deletionReason`, `restoredAt`, `restoredBy`, `deletedWithCascade`). `sessionUpdateSetValues` strips only `id`/`workspaceSubdomain`/`createdAt` (`:47-55`), so the `onConflictDoUpdate` set list (`:96-99`) includes the sextuple taken from the record the caller read. The OCC pre-read does not filter `deleted_at` (`:78-82`).

**Impact.** Any save whose read predates a concurrent archive writes `deleted_at = null` (and `deleted_with_cascade = false`) without stamping `restored_at/restored_by` — resurrecting the session or, under RLS where the archived row is hidden from the conflict read, failing in an undefined way. It also lets bulk save / db-sync (which do not filter archived rows) edit trashed sessions with no provenance. Under RLS the archived conflict row is invisible to the upsert, so the same save can error at the uniqueness boundary instead of updating — either way the write model is unsafe. Violates the soft-delete rule §6.12.

**Fix.** Never write soft-delete columns from the aggregate save: build insert/update values from domain fields only; resurrection belongs to the restore path. Add the version predicate (`WHERE updated_at/version = expected`) to the upsert so a concurrent archive/update yields 409/0 rows instead of a silent overwrite.

#### UCS-04 — Bulk status applies cancellation effects to sessions it did not update

**Evidence.** `bulkUpdateSessionsStatus` filters transition-allowed ids (`sessionsUseCases.ts:250-254`), writes them (`:255-259`) then calls `onSessionsCancelled(tenant, allowed)` (`:260`). The repository returns counts only (`sessionRepositoryList.ts:253-283`), so an id that failed the update (concurrently deleted, or a later statement failure) is still included in the enrollment/invoice effects.

**Fix.** `RETURNING id` from the bulk update, return `{updatedIds, failed}`, and fan out cancellation side effects from `updatedIds` only. Test: cancel a batch where one id is deleted between the read and the write.

#### UCS-05 — Rollover start can strand a `queued` run that blocks every future rollover

**Evidence.** `createPromotionRun` commits the run (`sessionRolloverUseCases.ts:75-81`) after a queued/running guard (`db/repositories/sessionPromotionRepository.ts:44-55`); `enqueueBackgroundJob` can then fail (`services/backgroundJobWorkerService.ts:183-228` → job marked failed, `QueueUnavailableError`). The failure path never touches the run row, so `status` stays `queued` and every new attempt is rejected as “already running”.

**Fix.** Create the job row and the run in one DB transaction, dispatch after commit, and on dispatch failure mark the run `failed` (or delete it) in a compensating transaction. Add a stale-run sweeper (queued/running without a matching job, older than N minutes) and an audit row for run state transitions.

#### UCS-06 — The rollover job is a saga of independent transactions with replica reads and a retry gap

**Evidence.**

- `ensureTarget` commits the target session (`sessionRepositoryPersist.ts` via `saveSession`), then the run pointer (`sessionRolloverJob.ts:121-122`) in separate transactions; staff and calendar copies are further per-row transactions (`:124-135`, `copySectionStaff` `:75-105`).
- On retry, an existing target short-circuits (`:119`) and **skips staff/calendar copy entirely**, so a copy that failed last time is never retried.
- Read paths used inside the job go to the read replica: `findPromotionRun` (`sessionPromotionRepository.ts:95-112`) and `findPromotedSourceIds` (`:136-158`); the file itself warns about replica lag for the target read-back (`sessionRolloverJob.ts:136`).
- Carried enrollments get fresh random ids (`enrollmentRolloverUseCases.ts:49-68`) and `bulkSaveEnrollments` upserts on `(workspace, id)` (`db/repositories/enrollmentRepositoryPersist.ts:65-95`), so the duplicate guard is only the out-of-band unique index `enrollments_session_promoted_from_uidx` (`scripts/session_promotion_concurrent_indexes.sql`) → a stale `done` set triggers `23505` and fails the whole carry batch.
- Per-enrollment source closes run in their own transactions (`sessionRolloverJob.ts:174-190`), and progress is written per row.

**Impact.** Crashes/retries can leave: a draft target with no run pointer (a second draft on retry), a copied session with no staff/calendar, duplicate-carry failures, and under-reported counters.

**Fix.** Make the run a checkpointed saga: one transaction per target (create target + write run pointer), a `step`/`copied` marker (or a `copy_state` JSON/columns) so staff/calendar resume, all job reads on the primary (`withTenant`, not `withTenantRead`), `INSERT … ON CONFLICT DO NOTHING` for carried enrollments, and one transaction per bounded chunk of source closes. Audit each run transition.

#### UCS-07 — Lifecycle mutations are read-then-write with no lock or OCC

**Evidence.** `cancel` loads the session, checks the transition, then calls the raw bulk-status update (`sessionLifecycleOpsUseCases.ts:56-92`, status write at `:72`); `postpone` loads, checks, then updates dates (`:95-144`). Neither takes `FOR UPDATE` nor passes a version predicate. Bulk status pre-reads statuses in a separate read path (`sessionsUseCases.ts:250-254`).

**Impact.** A concurrent edit (which bumps the aggregate) can be overwritten by a cancel/postpone computed from the stale read — the exact scenario OCC exists for; two concurrent cancels can both pass the state check. The repo's OCC predicate is bypassed because the raw status/date writers do not accept a token.

**Fix.** Route every lifecycle write through a versioned/`FOR UPDATE` path (load with lock, re-check, write, return the new token), and require the token on cancel/postpone like `PUT` does.

#### UCS-08 — Cancel claims atomic billing; settlement swallows failures and enrollment withdrawals are unaudited

**Evidence.** The cancel comment promises “the status change and the enrollment/invoice effects must land together” (`sessionLifecycleOpsUseCases.ts:62`). `endLiveEnrollments` loops enrollments (`enrollments/use-cases/enrollmentEndUseCases.ts:30-43`); `settleEnrollmentWithdrawal` catches invoice-cancel errors and pushes them into `review` (`finance/use-cases/financeEnrollmentBillingUseCases.ts:18-37`); `applyEnrollmentWithdrawal` writes the enrollment, placement and timeline but no modern-audit or outbox row (`db/repositories/enrollmentOperationsRepository.ts:135-179`).

**Impact.** A business failure in settlement is reported as “review” while the transaction still commits, and a DB failure aborts the transaction only after the catch has already masked it; either way the response reports success and the enrollment mutation exists only in the timeline — not in the audit chain or outbox. Session cancel / rollover side effects are therefore partially invisible to compliance and CDC consumers.

**Fix.** Distinguish business “needs review” outcomes (paid invoices) from unexpected failures: rethrow the latter so the transaction rolls back. Record one audit row per ended enrollment (and an outbox event) inside the same transaction; keep the batched outbox emission.

#### UCS-09 — Transaction ownership is split between transport and domain

**Evidence.** Core CRUD/bulk routes own `withTenant` (`sessionContractRouter.ts:46-50,73-77,107-111,146-150,179-183,206-210`; `sessionBulkContractHandlers.ts:24-33,56-60,83-87`); lifecycle/completion/section use cases own theirs. `sessionsUseCases` read ambient tenant context and call repositories that open their own transactions, relying on the route's outer transaction for atomicity/read-your-writes. The import job runs `runWithTenant` per row with no transaction (`sessionImportJob.ts:21-57`).

**Impact.** Atomicity and consistency depend on the entry point, not the domain. Non-HTTP callers (queue, scripts, future API) get separate transactions for read-then-write and replica reads (`findSessionById` uses `withTenantRead`), and imports are N transactions with no batch atomicity. It also makes the use cases untestable for transaction behaviour without route scaffolding.

**Fix.** Move the transaction boundary into the use cases (or a `runInTenant` decorator around the facade); routes call one method and map errors. Keep the replica for list/read-only paths only. Batch the import (single transaction per chunk with per-row error reporting).

#### UCS-10 — Clean Architecture is nominal across the academic structure

**Evidence.** V1–V6 above: `typeof` ports, direct adapter imports, pass-through use cases, domain rules in `db/repositories/*`, god-port, duplicate `findSessionById`, dynamic faculty import, route-level setup orchestration and legacy facade.

**Impact.** The use-case layer cannot enforce invariants it does not own; changing a repository signature breaks the “interface”; testing transaction/authorization behaviour requires module mocking; the route is the only place where some rules exist.

**Fix.** See §7 (refactoring plan): hand-written segregated ports, one composition root with injection, domain rules moved to `sessions/domain` and called from use cases, a `sessionsSetupUseCases` slice, and deletion of the legacy facade.

### Medium

| ID | Finding | Evidence | Recommendation |
| --- | --- | --- | --- |
| UCS-11 | Rollover silently graduates on a partial/empty class map; preview/start differ; age-calc date ignored | `sessionRollover.ts:44-49,106-116`; `sessionRolloverUseCases.ts:36-42`; `sessionRolloverPlan.ts:42-53` | Require full class-map coverage (or derive `defaultPromotionClassMap`) for `promote`; validate uniqueness; run the same status/eligibility checks in preview; pass the class's `ageCalculationDate` |
| UCS-12 | Cache eviction / WS broadcast run inside the write transaction | `sessionsUseCases.ts:150-151,183-185,199-201`; `sessionLifecycleOpsUseCases.ts:88-89`; `sessionCompletionUseCases.ts:67-68` | Emit after commit (deferred side-effect queue or explicit `afterCommit`), as `services/dashboardPreferencesService.ts:19-32` documents |
| UCS-13 | Setup writes audit best-effort outside the transaction; normalization/validation in the route | `lib/createCollectionAuditHelper.ts:62-71`; `sessionSetupContractHandlers.ts:105-185,212-240` | New `sessionsSetupUseCases`: validate → upsert → audit in one transaction; route becomes a thin adapter |
| UCS-14 | N+1 write loops | `enrollmentEndUseCases.ts:30-43`; `sessionRolloverJob.ts:75-105,174-190`; `sectionOperationsRepository.ts:69-114`; `sessionImportJob.ts:21-57` | Batch (single `UPDATE … WHERE id IN`, chunked `inArray`, one progress update per chunk) |
| UCS-15 | Error taxonomy inconsistency; restore has no `mapRestoreError`; false-success routes | `sessionsUseCases.ts:76-82`; `lib/contractError.ts:63-75`; `sessionContractRouter.ts:179-184,206-211`; `sessionBulkContractHandlers.ts:38,65,91`; `sessionImportJob.ts:46-52`; `academicCatalogRouter.ts:29-37` | Use only the typed domain errors; check booleans; one fallback type; sanitize import messages; reuse `handleContractError`; add `mapRestoreError` |
| UCS-16 | Contract typing gaps: core errors `z.unknown()`, no 409, setup bodies untyped | `contracts/sessions.contract.ts:125-162,209-233`; `sessionLifecycleOps.contract.ts:14-19` | Declare 409 on update/delete/restore; use `errorResponse`; type setup bodies with the settings schemas |
| UCS-17 | Validation gaps: import `as never`, free-form currency, empty update body, date range only when both dates exist, faculty check before existence check | `sessionImportJob.ts:29-43`; `sessionTypes.ts:161`; `sessionLockGuard.ts:59-67`; `sessionsUseCases.ts:125-127` | Validate rows with the session DTO; validate currency against the supported set; require at least one field; enforce lifecycle-specific date requirements; check existence first |
| UCS-18 | Teacher row-scope bypass semantics | `teacherSectionScope.ts:6-7,21-33,49-57` | Dedicated `sessions.row_scope.bypass` permission (or role check) and an explicit policy for non-faculty staff |
| UCS-19 | Very long cancel transactions (all enrollments + invoice settlement in one tx) | `sessionLifecycleOpsUseCases.ts:56-92`; `enrollmentEndUseCases.ts:30-43` | Bounded chunks with resumable state, or a queued cancellation job for large sessions |
| UCS-20 | Section close writes then throws (relies on rollback); duplicated pre-checks | `sectionOperationsUseCases.ts:147-168`; `:55-100` vs `sectionOperationsRepository.ts:136-186` | Check “still enrolled” before the close write; keep one invariant location |
| UCS-21 | Legacy facade duplication | `services/sessionService.ts:1-22`; `sessionsExportService.ts:22`; `dashboardSummaryService.ts:19` | Migrate importers to the use-case facade and delete the alias |
| UCS-22 | Rollover reporting undercounts on retry and hides skipped placements; no run audit | `sessionRolloverJob.ts:141-204` (counts reset each attempt; `plan.flatMap` drops rows silently at `:164-170`) | Accumulate counts from persisted outcomes; report skipped placements; audit run transitions |
| UCS-23 | Completion evaluation writes every enrollment without per-record audit and without a completed-session guard | `sessionCompletionUseCases.ts:58-71`; `db/repositories/sessionCompletionRepository.ts:88-135` | Guard the session state; audit per enrollment (hash chain) with one batched outbox |
| UCS-24 | Audit rows lack `oldState`; extra re-read in postpone | `sessionRepositoryPersist.ts:131-138`; `sessionCascadeEvents.ts:42-54`; `sessionLifecycleOpsUseCases.ts:142` | Capture `oldState` at the write choke point; return the freshly written row from the write path |

## 7. Refactoring plan (recorded, **not applied**)

Ordered by risk reduction per unit of work; each step is independently shippable.

1. **RLS restore fix (unblocks data recovery).** Add `enableIncludeDeleted`/`withIncludeDeletedScope` to the four session paths in UCS-01; make `includeDeleted` explicit in the port. Tests run as `mms_app`.
2. **Make writes safe.** (a) Return the DB token from create; (b) remove the sextuple from `sessionWriteValues`/`sessionUpdateSetValues`; (c) add the version predicate to the upsert; (d) route cancel/postpone/bulk status through the versioned write. Tests: stale create-edit 409, concurrent archive vs update 409/0-rows, bulk status with a deleted id.
3. **Move transaction ownership into the domain.** Introduce `sessions/use-cases/runInSessionsTenant.ts` (thin wrapper over `withTenant`) and wrap every facade method; delete route-level `withTenant` from the sessions handlers. Batch the import.
4. **Rollover saga.** Run + job row in one transaction; compensating failure; checkpoint columns for staff/calendar; primary reads; `ON CONFLICT DO NOTHING` for carried enrollments; bounded chunks for closes; stale-run sweeper; run audit.
5. **Ports and placement.** Hand-write segregated ports (`SessionReads`, `SessionWrites`, `SectionWrites`, `StaffWrites`, `CatalogWrites`, `LinkWrites`, `CompletionWrites`, `PromotionRuns`, `WorkspaceClock`), inject them through one composition root (mirror `createSessionsUseCases`), move the invariants from `sectionOperationsRepository`/`sectionStaffRepository`/`sectionStudentRolesRepository` into `sessions/domain` called by use cases, merge the duplicate `findSessionById`, and remove the dynamic faculty import.
6. **Setup slice + side effects.** `sessionsSetupUseCases` (normalize → upsert → audit in one tx); post-commit cache/WS emission everywhere.
7. **Contracts and errors.** Add 409s, replace `z.unknown()`, type setup bodies, standardize on typed domain errors, add `mapRestoreError`, sanitize import errors.
8. **Cleanup.** Remove `services/sessionService.ts`, fix the teacher-scope permission model, add lifecycle-specific date invariants, and (with the schema review) the missing DB constraints.

## 8. Test plan for the remediation change set

| Test | Proves |
| --- | --- |
| `db-integration/sessionRestoreRlsDb.integration.test.ts` (role `mms_app`) | archived row hidden by default, restore round-trip, bulk restore, trash list/export |
| `db-integration/sessionOccLifecycleDb.integration.test.ts` | stale token → 409 for update/postpone/cancel; archive-vs-update race leaves the session archived |
| `db-integration/sessionBulkStatusDb.integration.test.ts` | effects only for `RETURNING` ids |
| `db-integration/sessionRolloverResumeDb.integration.test.ts` | run+job atomicity, dispatch failure compensation, resume copies staff/calendar, duplicate carry is a no-op |
| `db-integration/sessionCancelAtomicityDb.integration.test.ts` | invoice failure rolls back; enrollment audit/outbox rows exist |
| `__tests__/sessionsUseCasesTransactions.test.ts` | use case owns one transaction per operation; no route-level wrapping |
| `__tests__/sessionsCreateResponse.test.ts` | `updatedAt` present after create; immediate stale PUT → 409 |
| `__tests__/sessionImportValidation.test.ts` | invalid currency/date rejected with a sanitized row message |
| `__tests__/sessionErrorTaxonomy.test.ts` | every failure maps to the declared status/type; no `type:"error"` fallbacks |
| `__tests__/sessionSetupAudit.test.ts` | setup write + audit share one transaction |

## 9. Open questions

1. **RLS restore fix shape:** add the GUC inside the sessions repositories (like catalogs) or at the use-case boundary (like Students)? Recommendation: repository methods that require archived rows, exposed through an explicit `includeDeleted` port member.
2. **OCC token:** keep `updatedAt` (ms) or introduce a `version` column? The schema review recommends `version`; this review assumes that is the long-term direction.
3. **Rollover atomicity target:** one transaction per run (bounded by student count) or the checkpointed saga? Recommendation: saga with a single-transaction target creation and chunked closes.
4. **Teacher row scope:** is every non-faculty staff user intended to bypass the scope, or should a dedicated permission replace `sessions.delete`?
5. **Setup ownership:** should setup writes stay in `services/*` (with a use case wrapper) or move fully into `sessions/use-cases`?
6. **Legacy facade removal:** confirm no external importers of `services/sessionService.ts` before deletion (repo-wide grep finds `sessionsExportService.ts:22` and `dashboardSummaryService.ts:19`).

## Appendix — files and tests inspected

**Use cases/repositories:** `sessions/use-cases/{sessionsUseCases,sessionReadUseCases,sessionLockGuard,sessionLifecycleOpsUseCases,sessionCompletionUseCases,sessionRolloverUseCases,sessionRolloverPlan,sessionRolloverJob,sectionOperationsUseCases,sectionStaffUseCases,teacherSectionScope,academicCatalogUseCases,registrationLinkUseCases,sessionImportJob}.ts`; `sessions/repository/{sessionsRepository,sessionsRepositoryAdapter,sessionsAcademicRepository,sessionsAcademicRepositoryAdapter,sessionRolloverRepository*,sessionCompletionRepository*}.ts`.

**Persistence:** `db/repositories/{sessionRepositoryPersist,sessionRepositoryCascade,sessionRepositoryCascadeBulk,sessionCascadeEvents,sessionRepositoryHydrate,sessionRepositoryQueries,sessionRepositoryList,sessionPromotionRepository,sessionCompletionRepository,enrollmentOperationsRepository,sectionOperationsRepository,sectionStaffRepository,sectionStudentRolesRepository,academicCatalogRepository,registrationLinkRepository,repositoryMappers,enrollmentRepositoryPersist}.ts`; `enrollments/use-cases/{enrollmentEndUseCases,enrollmentRolloverUseCases,enrollmentOperationsUseCases}.ts`; `finance/use-cases/financeEnrollmentBillingUseCases.ts`.

**Services/libs:** `services/{genericRelationalService,sessionService,sessionConfigService,sessionLookupsService,sessionPreferencesService,sessionsExportService,backgroundJobWorkerService,auditTrailService,dashboardPreferencesService}.ts`; `lib/{contractError,httpErrors,createCollectionAuditHelper,createLookupKindPutHandler,crudResourceRoutes,crudBulkRouteHelpers,softDeleteHelpers,tenantContext}.ts`; `db/{tenant-context,dbTransactions,tenantTransactionGuards,rlsRoleGuard}.ts`; `middleware/authenticate.ts`; `scripts/provisionRlsRole.ts`.

**Routes/contracts:** `routes/tenant/sessions.ts`, all `routes/tenant/sessions/*.ts`; `packages/shared/src/contracts/{sessions,sessionLifecycleOps,sessionRollover,sessionCompletion,sessionSections}.contract.ts`; `packages/shared/src/sessions/**`; `packages/shared/src/schemas/sessions.dto.ts`.

**Tests:** `__tests__/sessionsUseCases.test.ts`, `sessionsSoftDelete.integration.test.ts`, `sessionsWriteSsot.integration.test.ts`, `sessionCascadeAudit.test.ts`, `sessionSectionOwnership.test.ts`, `sessionSortFields.test.ts`; `__tests__/db-integration/{sessionLifecycleOpsDb,sectionOperationsDb,sectionStaffDb,sessionRolloverDb,sessionCompletionDb,academicCatalogsDb,readonlyPathAudit}.integration.test.ts`; `__tests__/rls/rlsEnforcement.db.integration.test.ts`; `.github/workflows/ci.yml` (test-db/RLS roles).

**Method limits:** no production database, no `test:db`/`test:rls` run, no runtime change in this pass; statements about production behaviour follow from the migration policies plus the documented runtime role.

**Documentation gates:** `node scripts/check-docs.mjs` (index + 0 broken links) and `node scripts/verify-rules-integrity.mjs` pass; `git status` shows only this document and the `docs/README.md` index line (plus the companion schema review from the same day).
