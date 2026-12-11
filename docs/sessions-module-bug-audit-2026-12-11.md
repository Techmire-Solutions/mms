# Sessions module — bug audit & fixes (2026-12-11)

Whole-module review of `@mms/mod-sessions` and its shared contracts (`packages/contracts/src/sessions`,
`packages/contracts/src/schemas/sessions.dto.ts`): repositories, use-cases, routes, contracts, hooks,
and the class-detail/session-detail surfaces. Bugs were reproduced from the production path (contract
parse → use-case → repository SQL, or hook → mutation → cache) before being fixed; every fix that can
be pinned without Postgres carries a regression test.

## 1. Identified vulnerabilities / loopholes

### Critical / high

| #   | Finding                                                                                                                                                                                                                                                                                                                                                                                  | Where                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 1   | **Partial session PUT re-hydrated every create default.** Zod 4 keeps `.default()` through `.partial()`, so `{ name }` parsed to `{ name, status: "draft", classes: [], faculty: [], baseFee: 0, currency: "PKR", … }`. Spread over the stored record that reset the lifecycle, deleted every class and zeroed the fee — a silent data-loss path for any partial API client. | `packages/contracts/src/schemas/sessions.dto.ts:72`                  |
| 2   | **A rollover-duplicated (or restored) session could never be edited.** `updateSessionById` re-derived `overlap_exempt` from the workspace preference, so an exempt target overlapping its source failed the friendly 409 and then the DB exclusion constraint.                                                                                                                          | `packages/modules/sessions/src/backend/use-cases/sessionsUseCases.ts:190-224` |
| 3   | **Bulk archive bypassed the lifecycle guard.** Single delete refuses a non-terminal session without override+reason; `POST /api/sessions/bulk-delete` (and its job) reached the cascade with no status check, cascading live enrollments into the trash.                                                                                                                               | `sessionTrashUseCases.ts:68`                                         |
| 4   | **Enrollment-trend report always reported 0.** The SQL aliased the aggregate `cnt`; the mapper read `row.students`.                                                                                                                                                                                                                                                                    | `repository/db/sessionRepositoryReport.ts:76`                        |
| 5   | **Backup restore/sync exempted every live session from the no-overlap constraint.** The probe did not exclude the restored row, so an existing live session matched itself and was written back `overlap_exempt = true`, permanently disabling `sessions_no_overlap_excl` for it.                                                                                                      | `repository/db/sessionRepositoryDates.ts:39`                         |
| 6   | **Editing one timetable period deleted every other dated timetable of the class.** The draft rebuilt `timetables` as a single element; the persist layer replaces the whole child collection.                                                                                                                                                                                          | `frontend/.../class-detail/useClassDetailAcademicDraft.ts:85`        |
| 7   | **Editing scholarship criteria deleted every other scholarship.** Same array-replacement defect on `scholarships`.                                                                                                                                                                                                                                                                     | `useClassDetailAcademicDraft.ts:121,131`                             |
| 8   | **A saved session resolved as an error in the detail drawer.** The mutation wrote `{ session }` into the detail cache while `sessionDetailQueryOptions` stores `Session \| null`; `query.data.id` was undefined and the resolver flipped `isError`.                                                                                                                                    | `frontend/tenant/hooks/useSessionMutations.ts:167`                   |

### Medium

| #   | Finding                                                                                                                                                                                                                              | Where                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| 9   | Creating a session directly as `open` bypassed the `requireBudget` activation guard that every transition enforces.                                                                                                                   | `sessionsUseCases.ts:116`                                             |
| 10  | Teacher row-scope ignored the date for timetable-based access: one period granted attendance/exam access to that class on every date. `listTaughtStudentIds` had the same unbounded window.                                            | `repository/db/teacherSectionScopeRepository.ts:65,171`               |
| 11  | Hydrated class quota summed **closed** sections, inflating seat counts above what enrollment checks accept.                                                                                                                            | `repository/db/sessionSectionsHydrate.ts:108`                         |
| 12  | Section merge/split/close changed the active-section set without resyncing `session_classes.capacity`, violating the persist-layer invariant (stale reports/list quota).                                                               | `repository/db/sectionOperationsRepository.ts`                        |
| 13  | Merging into an uncapped section (`capacity = 0`) was always rejected, although the merge repository treats 0 as "no cap".                                                                                                             | `packages/contracts/src/sessions/sectionOperations.ts:41`             |
| 14  | CSV/XLSX export: the header advertised system-metadata columns the data grid strips (shifting later headings, including custom fields), the tabbed `settings.fields` map produced `basic`/`financial` junk columns, and Setup field toggles were never honoured. | `packages/contracts/src/sessions/sessionsExportUtils.ts`              |
| 15  | The async bulk-status job accepted a cancel with no reason; every item then failed inside the job (the transition guard rejects it) and the job still "completed".                                                                     | `backend/routes/sessionBulkContractHandlers.ts`                       |
| 16  | `endSectionStaff` could extend a single-holder assignment into its successor's term, producing two simultaneous class/subject teachers.                                                                                                | `repository/db/sectionStaffRepository.ts:201`                         |
| 17  | Postponement shifted `enrollment_deadline` but not `drop_deadline`, leaving withdrawal windows stranded in the past.                                                                                                                   | `repository/db/sessionTransitionRepository.ts:188`                    |
| 18  | Completion audit counted every re-evaluated row as "changed"; the idempotent UPDATE has no status predicate.                                                                                                                          | `repository/db/sessionCompletionRepository.ts:136`                    |
| 19  | Re-activating a closed section kept `closed_on`/`closed_reason`, so a live section kept emitting `section_closed`.                                                                                                                     | `repository/db/sessionRepositorySections.ts:147`                      |
| 20  | Offset paging sorted on non-unique columns with no `id` tie-breaker (tied rows can repeat/skip across pages); descending date sorts led with undated rows (`DESC` ⇒ nulls first).                                                      | `repository/db/sessionRepositoryList.ts:41`                           |
| 21  | The rollover job was dispatched to BullMQ **inside** the DB transaction, so a worker could claim it before the run row committed (and a rollback left a detached job).                                                                  | `use-cases/sessionRolloverUseCases.ts:97`                             |
| 22  | Widget `avg`/`sum` used `Number(null)`/`Number("")` (⇒ 0), dragging averages down for nullable fields.                                                                                                                                | `packages/contracts/src/sessions/sessionsWidgetAggregate.ts:30`       |
| 23  | The widget-aggregate cache key was built from widget ids only, so editing a widget's filter/operation reused the previous result for 30 s.                                                                                            | `frontend/tenant/hooks/useSessions.ts:154`                            |
| 24  | A failed registration-link save decorated the next, freshly opened form (the error lived in hook scope).                                                                                                                               | `frontend/tenant/hooks/useRegistrationLinks.ts:30`                    |
| 25  | The session entity descriptor advertised a `code` field that does not exist on `Session` and had no translation key in any locale (always empty, sortable-by-nothing column).                                                          | `frontend/tenant/lib/sessionDescriptors.tsx:25`                       |
| 26  | `normalizeSessionsSettings` returned the process-wide `fieldOrder` array by reference and `resolveSessionsFieldsMap` pushed seed fields into the caller's arrays (mutating the persisted document / tenant defaults).                  | `packages/contracts/src/sessions/sessionSetupSettings.ts:48`, `sessionSetupFields.ts:29` |
| 27  | The refreshment remove button had no `type="button"` inside the class `<form>`: a click would submit/save the modal.                                                                                                                   | `.../ClassDetailRefreshmentItem.tsx:96`                               |
| 28  | A transition response was hydrated from the read replica, so the caller could receive the pre-transition status right after a successful write.                                                                                        | `use-cases/sessionTransitionService.ts:124,209`                       |
| 29  | Removing a session faculty member had no `try/catch`: a rejected update (locked session, network) became an unhandled promise rejection with no user feedback.                                                                         | `frontend/.../faculty/useFacultyManagementState.ts:79`                |

## 2. Mitigations & automated safeguards

- `packages/contracts/src/__tests__/sessionWriteSchema.test.ts` — a partial update body keeps only the
  keys the caller sent (`{ name }` stays `{ name }`; collections/lifecycle fields stay absent).
- `packages/contracts/src/__tests__/sessionsExportUtils.test.ts` — tabbed settings produce no junk
  columns, in-tab toggles hide fields, and metadata columns are dropped from the prepared list so the
  CSV header matches its rows.
- `packages/contracts/src/sessions/sessionsWidgetAggregate.test.ts` — `avg` skips null/empty values.
- `packages/contracts/src/sessions/sectionOperations.test.ts` — `sectionMergeShortfall` treats
  `capacity = 0` as uncapped.
- `packages/modules/sessions/src/backend/__tests__/sessionsUseCases.test.ts` — a stored row-level
  overlap exemption survives an edit; `open` creation is refused when `requireBudget` is on (and
  allowed once a class carries a budget); bulk archive refuses live sessions.
- `packages/modules/sessions/src/backend/__tests__/sessionTransitionService.test.ts` — transition
  reads the primary (`findSessionByIdPrimary`).
- `src/frontend/tenant/hooks/useSessionMutations.test.tsx` — the detail cache holds the saved session
  object itself, not `{ session }`.
- `src/frontend/.../class-detail/useClassDetailAcademicDraft.test.ts` — editing the first
  timetable/scholarship preserves every sibling row.
- Faculty removal now catches a failed save and surfaces it (existing tests cover the tab render).
- `src/backend/__tests__/db-integration/sessionsIntegrityDb.integration.test.ts` — a restore that only
  overlaps itself leaves `overlap_exempt = false` (**not executed here**: no local Postgres).
- `src/backend/__tests__/db-integration/sessionsReportDb.integration.test.ts` — enrollment trends sum
  to the live enrollment count (**not executed here**).

Code safeguards: `requireBudget` is enforced at creation; bulk archive filters to terminal rows;
section operations resync the derived class quota inside their transaction; the restore probe excludes
the record under write; single-holder staff assignments are guarded against successor overlap;
ordering always ends with a deterministic `id asc`; rollover dispatch happens after commit and marks
the run failed if the queue rejects it.

## 3. Resilience justification

- Every session write still runs inside `withTenant` (RLS + transaction); transition guards, CAS and
  audit share that transaction, so a rejected guard rolls the whole request back.
- New lifecycle checks reuse the existing single sources of truth (`SESSION_TRANSITIONS`,
  `SINGLE_HOLDER_SECTION_ROLES`, `remainingSeats`' “0 = uncapped” convention) instead of duplicating
  rules; tenant-scoped predicates are unchanged on every changed query.
- Derived state (class quota, active-section capacity, completion outcome) is recomputed from the
  same rows the readers use, inside the writer's transaction.
- Timetable-based teacher scope is now date-exact; teachers of sectioned classes keep access
  through `section_staff_assignments`, which migration 0167 backfilled from the timetable.
  Legacy undated timetable rows no longer grant every-date access (that was the loophole).
- Client caches now use the same shapes/keys the queries define; imports remain typed against the
  shared contracts.

## Deferred (named, not silently dropped)

| Id  | Item                                                                                                                                                                             | Why deferred                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| D1  | Completion **Evaluate / Issue certificates** has no UI to acknowledge gate violations + reason, and the Evaluate button is disabled when no criteria are configured, so `allowNoCriteria` is unreachable. | Server contract is intentional; resolving needs a product decision + new dialog copy in four locales.                    |
| D2  | Money/percentage inputs parse on every keystroke, so values below `1` (e.g. `0.50`) cannot be typed (`BudgetAddModal`, `ClassDetailFeesTab`, `ClassDetailBudgetTab`, `ClassDetailScholarshipTab`). | Requires a shared decimal input primitive in `@mms/ui` rather than four local fixes.                                       |
| D3  | Removing a session faculty member still has no confirmation dialog (the failure path is now handled).                                                                              | Needs new i18n keys in en/ar/ur/fa (none exist to reuse) and a confirm-dialog test; UX convention, not a correctness defect. |
| D4  | `DEFAULT_SESSION_STATUSES` still seeds legacy labels (`active`, `upcoming`); the lifecycle machine uses `draft/open/in_progress/completed/cancelled/archived`.                    | Legacy aliases normalize at the contract/filter boundary; changing the seed is a data migration for existing workspaces. |

## Verification

- `packages/contracts`: `tsc --noEmit` clean; `vitest run` 299 files / 2 512 tests pass.
- `packages/be-core`: `tsc -p tsconfig.json` clean (shared export factory unchanged).
- `packages/modules/sessions`: backend + frontend `tsc --noEmit` clean; `vitest` 20 files / 95 tests
  and 34 files / 105 tests pass; `eslint` clean; `prettier --check` clean.
- `apps/api`, `apps/tenant-web`, `apps/platform-web`, `packages/fe-core`: `tsc --noEmit` clean.
- Ratchets: `check:code-norms`, `check:db-projections`, `check:backend-boundaries`,
  `check:backend-structure`, `check:frontend-structure`, `check:module-boundaries`,
  `check:module-exports`, `check:work-directory`, `check:form-architecture`,
  `check:routes-inventory`, `check:money-safety`, `check:tdd-pairing` all pass.
- Not run here: the DB-integration suites (`test:db`) and `pnpm ci:local` — this environment has no
  PostgreSQL/e2e stack; the two new assertions in those suites are **untested** until CI runs them.
