# Sessions module — deep review round 2 (2026-12-12)

Second deep review of `@mms/mod-sessions` (~36k LOC across 348 source files), following
`docs/sessions-module-bug-audit-2026-12-11.md`. That audit was re-checked for regressions and then
the review pushed into areas it did not cover: the **module-access action stamp reached production
through**, write-time referential guards on the public registration-link path, and the
Postgres concurrency/idempotency contract of the bulk and completion writers.

Every finding below was reproduced through the path production uses — the route the module
registers and the guard it installs — not a neighbouring shape. Five defects were **fixed with
regression tests**; the rest are recorded with their evidence and status.

## 1. Identified vulnerabilities / loopholes

### Fixed in this review

| #   | Finding                                                                                                                                                                                                                                                                                                                                                                         | Where                                              | Status |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------ |
| 1   | **`PUT /api/sessions/lookups/:kind` demanded `sessions.write` from a setup writer.** The shared route-action rule anchored on the literal string `lookups\/:kind`, but `resolveModuleRouteAction` is called with the **registered** route URL — so the `:kind` placeholder never matched a request. A role holding `sessions.setupWrite` but not `sessions.write` was **403'd on every session lookup save** (statuses/levels/types/durations), while the handler only re-checks `setupWrite`. **Systemic: the same rule served four sibling modules** (`students`, `faculty`, `contacts`, `attendance`), whose `/lookups/:kind` PUT handlers each gate on their own `setupWrite` permission, so all five were mis-resolved to `write`. | `apps/api/src/lib/moduleRouteActionRules.ts:226`    | **Fixed** |
| 2   | **Editing an archived registration link was a silent no-op that answered 200.** The upsert carried `setWhere: isNull(deletedAt)`, which drizzle renders as `ON CONFLICT … DO UPDATE SET … WHERE <cond>`. For a soft-deleted row the conflict matched and the update was skipped, so the endpoint returned the *archived* link's stale values with `200 success` and wrote nothing. A caller could not distinguish "saved" from "ignored".                                                                                  | `repository/db/registrationLinkRepository.ts`       | **Fixed** |
| 3   | **A registration link could be attached to a session that does not exist.** `saveRegistrationLink` never verified `sessionId`. The FK `(workspace_subdomain, session_id) → sessions` only requires the session to exist *somewhere* in the workspace, so an unknown id was accepted; the link is the **public** entry point for applications, so submissions could be routed at a missing session.                                                                                                              | `repository/db/registrationLinkRepository.ts`       | **Fixed** |
| 4   | **Attached class ids were never checked against the target session.** Any class id (including one from a different session in the same workspace) was written into `session_registration_link_classes` and surfaced through the link's `classIds`, letting a link advertise classes that are not part of its session.                                                                                                                                  | `repository/db/registrationLinkRepository.ts`       | **Fixed** |
| 5   | **Widget-aggregate cache key ignored the widget's query — a stale-result defect the 2026-12-11 audit recorded as fixed.** `useSessionsWidgetAggregates` built its React Query key from `query.id` only (`sessionQueries.map(q => q.id).sort().join(",")`), while the endpoint's response is a map keyed by widget id. Editing a widget's filter/operation/target therefore **reused the previous definition's cached aggregate** for the full 30 s `staleTime` — and the stale value was indistinguishable from a fresh one because it arrived under the same id. Contacts and Finance both serialize the whole query; Sessions did not. | `frontend/tenant/hooks/useSessions.ts`              | **Fixed** |
| 6   | **Dead, divergent duplicate of a shared query key.** `SESSIONS_WIDGET_AGGREGATES_QUERY_ROOT` was defined in the module and re-exported through the public barrel, but never imported anywhere; it duplicated `SESSIONS_WIDGET_AGGREGATES_QUERY_KEY` from `@mms/fe-core` with a separately-built literal. A second definition of the same cache root is a silent-invalidation hazard (a future `invalidateQueries` against the stale copy would match nothing). | `frontend/tenant/hooks/sessionsQueryKeys.ts`        | **Fixed** |

Finding 1 is the more consequential of the two: it is an **authorization** defect, and it was
invisible to the coverage suite (see §2.1).

### Verified, not defects (recorded so they are not re-litigated)

| Area                                 | What was checked                                                                                                                                                                       | Result                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Catalog route actions                | `PUT/DELETE/POST /api/sessions/catalogs/:catalog/:id` stamp `setupWrite`, and the handlers gate `canManageSetup` — viewers cannot write setup data.                                        | Correct                                                                                    |
| Lifecycle action escalation          | `POST /:id/cancel|postpone|rollover[…]/completion/*` stamp `manage`; `/bulk-archive/jobs` and archive/restore stamp `delete`.                                                             | Correct                                                                                    |
| Data-export response leak            | `enforceSessionResponses` parses every declared response through its contract schema, stripping `overlapExempt`/`deletedBy`/`restoredBy` before they reach the wire.                       | Correct                                                                                    |
| `findOverlappingSessions`            | Reads the **primary** (not a replica) because the `sessions_no_overlap_excl` exclusion constraint lives there; mirrors the constraint's status predicate and `overlap_exempt = false`.      | Correct                                                                                    |
| Completion evaluate / certificates   | Both writes are idempotent under concurrency: `saveCompletionOutcomes` filters `certificate_issued_at IS NULL`, `markCertificatesIssued` filters `completion_status = 'completed' AND certificate_issued_at IS NULL`, and each audits in the same transaction. | Correct                                                                                    |
| Bulk-status per-item isolation       | Each item runs through the single transition service inside a `SAVEPOINT` on the ambient transaction, so one refusal cannot abort the batch; `hasActiveTransaction()` guards the no-transaction path. | Correct                                                                                    |
| Rollover job retry/resume            | Deterministic ids (`deterministicRolloverId`) plus carried/closed markers make a resumed attempt idempotent; retryable interruptions return the run to `queued`.                            | Correct                                                                                    |
| Tenant-scoped SQL                    | Every changed and reviewed query filters `workspace_subdomain`; catalog/section-staff/registration writes take `pg_advisory_xact_lock` before their read-modify-write.                     | Correct                                                                                    |

### Deferred (named, not silently dropped)

| Id  | Item                                                                                                                                                                          | Why deferred                                                                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `bulkUpdateSessionsStatus` catches per-item failures into a bare `failed` counter with no reason and no log; the contract's `sessionBulkResultResponseSchema` carries only `succeeded`/`failed`. | Enrollments returns `failures: [{id, message}]`; adopting that shape here is a **contract change** (new field, four locales of copy, FE toast copy) and needs a product decision, not a drive-by edit. |
| D2  | Registration links have no restore endpoint — the new archived guard tells the operator to "restore it before editing", but nothing in the sessions surface restores links.        | Pre-existing gap; the guard is still correct (it refuses instead of silently no-op'ing). Resolving needs a restore route + contract entry. |
| D3  | `DEFAULT_SESSION_STATUSES` still seeds legacy labels (`active`, `upcoming`).                                                                                                    | Unchanged from the 2026-12-11 audit (D4 there); legacy aliases normalize at the filter boundary and changing the seed is a data migration. |

## 2. Mitigations & automated safeguards

### 2.0 Verification of the fixes in §1

Every fix above was reproduced against the pre-fix tree, then re-run green after the change:

| Check                                                                | Before                       | After              |
| -------------------------------------------------------------------- | ---------------------------- | ------------------ |
| `registrationLinkRepository.test.ts` (new)                            | 4 failed / 1 passed          | **5 passed**       |
| `useSessionsWidgetAggregates.test.ts` (new)                           | 5 failed                     | **5 passed**       |
| `requireTenantModule.test.ts` — concrete `/lookups/statuses` assertion | fails (resolves `write`)     | **passes**         |
| `@mms/mod-sessions` backend suite                                     | —                            | **101 passed**     |
| `@mms/mod-sessions` frontend suite                                    | —                            | **124 passed**     |
| `apps/api` `requireTenantModule` + `moduleAccessCoverage`             | —                            | **19 passed**      |
| typecheck (`@mms/mod-sessions` ×2, `apps/api`)                        | —                            | **clean**          |
| `check:topology`, `check:code-norms`, `check:backend-boundaries`      | —                            | **passing**        |

### 2.1 Finding 1 — the safeguard that *missed* it, and the one that catches it

The existing coverage suite (`apps/api/src/__tests__/moduleAccessCoverage.test.ts`) pins expected
actions in `EXPECTED_MODULE_ROUTE_ACTIONS`, matched against `route.url`. For a parameterised route
that is the literal `PUT /api/sessions/lookups/:kind`. **Both the stamp and the resolver agree at
that placeholder URL, so the assertion was true at a URL no request ever carries** — it stayed green
while real requests were mis-resolved. The same test cannot catch this class of bug at all.

- `apps/api/src/__tests__/requireTenantModule.test.ts` — now asserts a **concrete kind**
  (`/api/sessions/lookups/statuses`) resolves to `setupWrite`, **for all five modules that register
  `PUT /lookups/:kind`** (`sessions`, `students`, `faculty`, `contacts`, `attendance`) plus four real
  sessions kinds, plus the negative case (`/lookups/statuses/extra` stays `write`). Red-phase
  evidence, with the regex reverted: `AssertionError: expected 'write' to be 'setupWrite'`; green
  with the fix.
- `apps/api/src/lib/moduleRouteActionRules.ts` — the shared rule now matches `lookups\/[^/]+`,
  a real segment, instead of the literal placeholder.
- `apps/api/src/__tests__/moduleAccessCoverage.test.ts` — adds the three sessions setup-write pins
  that were missing entirely (`field-config`, `preferences`, the catalog trio) and documents why the
  param-key pin alone is not sufficient.

### 2.2 Findings 2–4 — write-time referential guards

- `repository/db/registrationLinkGuards.ts` (new, 106 LOC) — `assertLinkOwnership`,
  `assertLinkNotArchived`, `assertSessionExists`, `assertClassesBelongToSession`,
  `findLinkGuardState`. Extracted rather than inlined to keep `registrationLinkRepository.ts` under
  the 300-line ceiling (309 → 274) and to give the public-link boundary one owner.
- `repository/db/registrationLinkRepository.ts` — the `setWhere` clause is **removed**; the archived
  case is now an explicit `ConflictError` thrown before any insert, and the session/class guards run
  inside the same `withTenant` transaction so validation and write commit or roll back together.
- `src/backend/__tests__/registrationLinkRepository.test.ts` (new, 5 tests) — SQL-shape + guard
  tests. Red-phase evidence against the original code: **3 of 5 fail**
  (`refuses to edit an archived link…`, `refuses a class id that does not belong…`,
  `guards the archived case itself…`); all 5 pass with the fix.

### 2.3 Regression check on the 2026-12-11 audit

The prior audit's fix list was re-read and its claimed safeguards confirmed present
(`sessionRepositoryQueries.findSessionByIdPrimary`, the bulk-archive terminal filter, the
overlap-exemption persistence, the ordering `id asc` tie-breaker, the export-utils column handling).
**One of its listed fixes had not actually landed:** finding 23 there ("the widget-aggregate cache
key was built from widget ids only, so editing a widget's filter/operation reused the previous
result for 30 s") is still present verbatim in `useSessions.ts` — the key was never widened. It is
fixed here as finding 5, with the invariant extracted into `sessionWidgetAggregatesSignature` so it
is directly assertable rather than needing a hook render.

### 2.4 Finding 5 — the cache-key invariant

- `frontend/tenant/hooks/useSessions.ts` — `sessionWidgetAggregatesSignature(queries)` is exported
  and serializes `{id, operation, target, filter, filterOperator, xAxis}` in id order. Sorting by id
  keeps the key stable under input reordering, so a re-render does not thrash the cache.
- `frontend/tenant/hooks/useSessionsWidgetAggregates.test.ts` (new, 5 tests) — filter, operation,
  target and xAxis each change the signature; order-independence and cross-widget distinction hold;
  and the regression case (same id, edited filter) changes the key. Red-phase evidence against the
  original id-only implementation: **3 of 5 fail** with
  `AssertionError: expected 'w1' not to be 'w1'`.

### 2.5 Finding 6 — one owner per cache root

- `frontend/tenant/hooks/sessionsQueryKeys.ts` — the unreferenced `…_QUERY_ROOT` re-export is
  removed; the module now re-exports only the `@mms/fe-core` registry, so a cache root has exactly
  one definition.

### 2.6 Areas verified clean (no change needed)

| Area                        | What was checked                                                                                                                              | Result                                                       |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| i18n completeness           | `pnpm run check:i18n` — ar/ur/fa fallback + missing keys, and the English core-split check.                                                    | **0 missing / 0 EN-fallbacks** across 10 504 keys             |
| Unused i18n keys            | `pnpm run check:i18n-unused` against the 286-key baseline.                                                                                     | ratchet held (286, unchanged)                                |
| A11y markup                 | Every `<button>` in the Sessions frontend; icon-only controls and form submits.                                                                | Unlabelled/untyped buttons appear **only in test fixtures**; production surfaces use `@mms/ui` primitives |
| A11y runtime coverage       | `e2e/tests/tenant/sessions-messaging-and-class-defaults.spec.ts` runs `assertNoSeriousA11yViolations` on the menu and composer.                  | present (**not executed here** — no browser stack)            |
| Query invalidation families | `invalidateSessionsQueries` covers list/detail/activity/completion/rollover-runs/report-aggregates/metrics/widget-aggregates/preferences/lookups. | Correct                                                       |

## 3. Resilience justification

- **Authorization:** the module gate resolves the action from the *registered* URL, which is exactly
  what the new test asserts against. Setup writes for sessions now resolve to `setupWrite` on every
  real path; handlers additionally re-check the same permission, so the change narrows rather than
  widens access (a setup writer still cannot archive, transition, or delete).
- **Public-link integrity:** the guards read their own rows inside the writer's transaction under
  RLS, so a session or class cannot be validated in one tenant snapshot and written in another. The
  two new lookups are single indexed statements on `(workspace_subdomain, id)` /
  `(workspace_subdomain, session_id)`.
- **Silent-write elimination:** replacing `DO UPDATE … WHERE` with an explicit pre-check converts an
  indistinguishable 200 into a typed `409 ConflictError`, which the shared session error handler
  already maps to a contract response; the alternative (letting the upsert recreate the row) would
  have resurrected archived links.
- **Concurrency:** unchanged and re-verified — per-item `SAVEPOINT` isolation for bulk transitions,
  `FOR UPDATE`/advisory locks on the read-modify-write section, catalog, staff and registration
  paths, and idempotent `IS NULL`-predicated writes for completion and certificates.

## Verification

| Check                                                                             | Result                                                                |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `@mms/mod-sessions` unit suites (backend + frontend)                               | **22 files / 101 tests** and **38 files / 124 tests** pass             |
| `apps/api` unit suite (`TZ=UTC vitest run`)                                        | **365 files / 2603 tests** pass                                        |
| Module-access suites (`moduleAccessCoverage`, `requireTenantModule`, `customRoleModuleAccess`, `moduleAccessGuard.integration`) | **4 files / 38 tests** pass                        |
| New `registrationLinkRepository.test.ts` red → green                               | 3 failed → **5 passed** with the fix                                   |
| New `useSessionsWidgetAggregates.test.ts` red → green                              | 3 failed (`expected 'w1' not to be 'w1'`) → **5 passed** with the fix   |
| `requireTenantModule.test.ts` red → green (regex reverted)                          | `expected 'write' to be 'setupWrite'` → **passes** with the fix        |
| `@mms/mod-sessions` `tsc --noEmit` (backend + frontend)                            | clean                                                                  |
| ESLint on changed files (repo compat shim)                                         | clean (exit 0)                                                         |
| `pnpm run check:i18n` / `check:i18n-unused`                                        | 0 missing, 0 EN-fallbacks, unused-key ratchet held                     |
| Gates: `check:code-norms`, `check:module-exports`, `check:module-boundaries`, `check:backend-boundaries`, `check:db-projections`, `check:backend-structure`, `check:frontend-structure`, `check:routes-inventory`, `check:docs`, `check:forms`, `check:work-directory`, `check:money-safety`, `check:topology`, `check:tdd-pairing`, `check:migration-indexes`, `check:migration-hygiene` | all pass |
| **Not run here**                                                                   | `test:db` (no local PostgreSQL) and Playwright/axe. The DB-integration suites and the E2E run are **untested** in this environment, not passing. |

### Note on the working tree

This review left its changes **uncommitted**. While it ran, the checkout was switched from
`fix/skip-prefetch-without-session` to `test/prefetch-interceptor-contract` and two unrelated commits
landed (`b4e2c2fe4`, `4dd3b51e6`, boot-prefetch/interceptor work on `packages/fe-core`), including an
edit to `packages/fe-core/src/api/client.test.ts`. That file is **not part of this review** and was
not touched here; the changes below are the 8 files in the diff. Re-run the gates before committing,
since the baseline these ratchets compare against may have moved.
