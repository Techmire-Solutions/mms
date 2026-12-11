# Sessions: bulk messaging actions + class-creation defaults (2026-12-11)

Two Sessions features: per-session bulk messaging audiences, and pre-filling a new class from the
most recently created class of the same session.

## 1. Session bulk messaging

### What shipped

- **Session detail drawer → “Message” menu** (`SessionMessageActions`). Three audiences, each with a
  WhatsApp / SMS / Email choice:
  - **Faculty** — active assignments on the session’s Faculty tab.
  - **Students** — every live, seat-holding enrollment of the session (student contact).
  - **Teachers** — faculty actually assigned to teach the session: class teachers
    (`session_classes.faculty_id`), section staff assignments (class/subject/assistant, not ended),
    and timetable period teachers + assistants.
- Selecting a menu item resolves the audience server-side, then opens the standard tenant
  `MessageComposer` with those recipients. The operator writes/sends from the composer; nothing is
  sent automatically.
- **`GET /api/sessions/:id/message-recipients?audience=faculty|students|teachers`** returns lean
  `{ id, name, phone, email? }` recipients (contact id + primary phone/email), deduped, addressable
  only, ordered by name. Requires `sessions.read` **and** `messaging.write` (recipient PII exists only
  to feed the composer).
- Missing/archived sessions are a 404; an unknown audience is a 400 at the contract boundary.

### Why server-side

Audience membership is authoritative data (live enrollments, effective-dated staff, timetable
period teachers). Resolving it in one tenant-scoped query avoids N+1 section-staff requests, avoids
the 500-id faculty resolve cap, and keeps the roster PII behind the existing tenant RLS + RBAC checks
instead of shipping it to a read-only role.

## 2. Class-creation defaults

- **First class in a session** → the standard blank class form (`EMPTY_CLASS`), unchanged.
- **Every later class** → the form opens pre-filled from the most recently created class in that
  session (`session.classes` is hydrated in `sort_order`, i.e. creation order): gender group, age
  range + calculation date, capacity, deadlines, status, class teacher, room, program, fees,
  schedules, budgets, discounts, refreshments, timetables + periods, scholarships + eligibility, and
  sections.
- Every pre-filled field stays editable before saving.
- The copied class gets a **fresh UUID for itself and every nested row**, and child/parent references
  (`classId`, `timetableId`, `scholarshipEligibilityId`) are re-pointed. Reusing source ids would
  upsert over the previous class's children.
- The name is auto-numbered (`Class A` → `Class A 2`, `Class 2` → `Class 3`) because session class
  names are unique (trimmed, single-spaced, case-insensitive); the user can rename it.

## 3. Adversarial loophole audit

### Identified risks

- **Vector 1 — Edge cases & payload integrity:** an empty audience (no faculty, no enrollments, no
  teachers, or contacts without phone/email) must not open an empty composer; a cloned class must
  not collide with the session’s unique class name; copied child rows with reused ids would overwrite
  the source class; archived sessions must not expose a roster; unknown/omitted audience must not be
  treated as `faculty`.
- **Vector 2 — Failure modes & silent failures:** a failed audience fetch must surface a toast, not
  an empty composer; duplicate clicks while resolving must not open two composers; composer output
  must use the standard tenant composer (logs/dispatch) rather than a bespoke send path.
- **Vector 3 — Security, authorization & multi-tenancy:** contact phones/emails are PII; the endpoint
  must not be reachable by a sessions reader without `messaging.write`; every join must be
  tenant-scoped; soft-deleted faculty/students/contacts must be excluded; the FE menu is hidden
  without messaging rights (visibility is not the boundary — the API re-checks).
- **Vector 4 — Concurrency & resource management:** one audience request per action; no unbounded
  polling or cache key collisions; a pending action cannot be re-entered; the composer handles
  batching/queueing as it does everywhere else.

### Mitigations shipped

- `sessionMessageContractHandlers`: `canReadCollection(sessions)` + `messaging.write` gate, tenant
  transaction (read-only), 403/404/400 contract responses.
- `sessionMessageRecipientsRepository`: tenant-scoped SQL, soft-delete/active filters, primary
  phone/email lateral picks, dedupe, addressable-only rows.
- `useSessionMessageActions`: single-flight pending guard, empty-audience toast, failure toast,
  `isApiError` description; composer opened through the host `TenantMessageComposerLauncher`
  (standard composer, templates, logs, rate limits, 429 handling).
- `createClassCreationSeed` + `suggestUniqueClassName`: fresh ids/remapped references, unique
  (number-suffixed) name capped at the column limit, derived projections cleared, source class not
  mutated.

### Automated tests

- `sessionMessageRecipientsRepository.test.ts` — SQL shape: faculty employment contacts, active-only
  faculty, student soft-delete + seat-holding statuses, section/timetable teacher sources, today
  bound; recipient trimming/empty-email/name fallback.
- `sessionsUseCases.test.ts` — audience delegation (tenant, session, audience, workspace day),
  404 for missing/archived sessions, no tenant context → empty.
- `sessions.integration.test.ts` (apps/api) — 200 recipients, 403 without `messaging.write`, 400 for
  an unknown audience.
- `sessionMessageRecipientsDb.integration.test.ts` — real-Postgres audience resolution,
  exclusions and cross-tenant isolation (5 tests; runs locally against PostgreSQL 16).
- `useSessionMessageActions.test.tsx` — composer opened with the audience/channel, empty and failed
  resolves surface toasts, second action ignored while pending.
- `SessionMessageActions.test.tsx` — trigger renders with messaging rights, hidden without them or
  for archived sessions.
- `classCreationDefaults.test.ts` — blank first class, copy from latest, fresh ids/re-pointed refs,
  derived fields cleared, no mutation.
- `ClassModal.test.tsx` — first class blank; subsequent class pre-filled (name/min/max/capacity).
- `invalidateStudentsQueries.test.ts` — the new query-key-only students invalidator refreshes the
  student list without reading the route-scoped students host.
- `enrollmentImpactInvalidation.hostless.test.ts` — enrollment fan-out refreshes enrollments,
  sessions, students, contacts and dashboard without either route-scoped host resolving.

### Resilience justification

- The endpoint reuses the existing tenant transaction + RLS boundary and the standard session error
  mapping; audience SQL is a single statement per request (no N+1), with the roster size as the only
  bound.
- Messaging is delegated to the existing composer pipeline, so dispatch batching, template tokens,
  logging, idempotency and 429 backoff keep working exactly as on the Messaging page.
- Class creation still persists through the existing aggregate save path; only the initial draft
  values change, and all values remain user-editable before the save.

### Verification runs

Environment: local PostgreSQL 16.14 (docker `mms-postgres`) + Redis 16, migrations applied via
`pnpm --filter mms-api run db:migrate`.

| Check | Result |
| --- | --- |
| Sessions real-Postgres suites (`pnpm --filter @mms/mod-sessions run test:db`) | 10 files / 51 tests pass, including the new `sessionMessageRecipientsDb.integration.test.ts` (faculty/students/teachers, soft-delete + address filters, empty session, tenant isolation) |
| Full API DB suite (`TZ=UTC pnpm --filter mms-api run test:db:coverage`) | 105 files / 608 tests pass, 1 skipped — including the IAM tenant-user OCC suite (see time-zone note below) |
| Sessions integration coverage ratchet (`scripts/ci/check-session-coverage.mjs`) | statements 48.60% (floor 45), functions 54.99% (floor 50), branches 39.58% (floor 35) — held |
| DB test hygiene + manifest | pass (33 skip-checked files, 72 suites / 500 cases) |
| New Playwright spec `e2e/tests/tenant/sessions-messaging-and-class-defaults.spec.ts` | **passes** (54.8s): first class blank, second class pre-filled + editable (`Tajweed A 2` → `Tajweed B`), faculty/students/teachers composers open with the resolved recipients, axe-clean menu + composer, drawer/menu/class modal inside the viewport at 375/768/1440 and in RTL, zero page errors |
| `e2e` typecheck + lint | pass |
| `sessions-lifecycle.spec.ts` regression (shares `createSessionAndClass`) | pass |
| `TZ=UTC pnpm ci:local --with-db` (Node 24.23.0, `.nvmrc` parity) | **passed** in 915s: frozen install, dependency audit, shared build, every gate, Prettier, full typecheck/lint, module/UI/FE/core/API tests with coverage, tenant + platform coverage, production build + bundle/boot-closure/PWA/deploy/serving budgets; DB integration **105 files / 608 tests pass, 1 skipped**; RLS **7 files / 40 tests pass**; sessions/finance/accounting coverage ratchets held. |
| `tenant-critical-lifecycles.spec.ts` (admissions → enrollment → LTR/RTL, fee settlement, report card) | **3 tests pass** after the post-write invalidation fix below |
| `tenant-operations-flow.spec.ts` (shared enrollment + session helpers, including the fixed wizard) | **passes** (52.7s) |
| Full Playwright suite (`E2E_FULL_SUITE=1`, isolated PostgreSQL on :5433) | **111 passed, 1 skipped, 0 failed** (16.0m) — including `form-smoke.spec.ts` (previously failing), `tenant-critical-lifecycles.spec.ts`, `tenant-operations-flow.spec.ts`, the a11y sweeps and the new sessions spec |
| `pnpm ci:local:full` | Every phase green across this verification: parity + DB/RLS, the full Playwright suite above, and Lighthouse mobile + desktop (3 runs each) against the production preview after bypassing a stale local Vite preview lock. |

### Verification follow-ups (fixed during this run)

**1. IAM tenant-user OCC suite is time-zone sensitive, not a code defect.**

`tenantUserPersistDb.integration.test.ts` failed locally in two OCC cases because the database
columns are `timestamp without time zone` (`0000_init.sql`) while the session process ran with
`TZ=Asia/Karachi`; node-postgres parses the naive value as local time, so the ISO token handed back
by `findTenantUserRowById` was shifted five hours and the compare-and-set never matched. Running the
suite with `TZ=UTC` (the CI runner's zone) passes all four cases, and the full API DB suite is green
with `TZ=UTC`. No production change was needed; use `TZ=UTC` when running DB suites on a non-UTC
machine:

`TZ=UTC pnpm --filter mms-api run test:db:coverage`

**2. Enrollment writes rejected after success when a route-scoped module host was not mounted.**

`invalidateEnrollmentImpacts` (used by the enrollments host and by sessions section operations) ran
the students invalidator through the sessions/students host surface. Host bridges are route-scoped
(the `#572` host-scoping optimization), so an `/enrollments`-first session threw
`Students host is not configured` inside the mutation's `onSuccess`: the enrollment was committed,
but `mutateAsync` rejected and the wizard stayed open. The live-push dispatcher hit the same error
for `students` events on unrelated routes.

Fix (host-free invalidators at the composition root):

- `apps/tenant-web/src/lib/query/invalidateStudentsQueries.ts` — students query keys + the globally
  mounted Contacts bridge, safe on any route.
- `apps/tenant-web/src/lib/query/enrollmentImpactInvalidation.ts` — now the app owns the fan-out with
  static key invalidators (enrollments, sessions, students, finance, admissions, placements,
  dashboard/widgets); no module host is resolved after a write.
- `SessionsHostProvider` and the live-push dispatcher use the same safe students invalidator.
- `@mms/mod-students` now exposes `invalidateStudentsModuleQueries` (query keys only); its existing
  `invalidateStudentsQueries` still refreshes contacts through the host on `/students` routes.

Pinned by `invalidateStudentsQueries.test.ts` and `enrollmentImpactInvalidation.hostless.test.ts`.
The untouched critical-lifecycle E2E passes (3/3), which is the real-surface proof that the wizard
closes after a successful enrollment.

**3. Roles & Permissions catalog edits were silently discarded (Setup looked read-only, and saves were dropped).**

Two independent defects surfaced from `form-smoke.spec.ts` failing on an admin session:

- **Setup edit hidden from admins.** `useModulePermissions` derived `canEditSetup` from the raw
  `settings.global.write` grant alone. That permission is only attached to the unrestricted roles in
  the RBAC catalog, so an admin (who the API authorizes through
  `canAccessRolesAndPermissions`) saw `SetupReadOnlyMessage` and no create/edit/save controls.
  `canEditSetup` now honors the same admin authority the API applies.
- **Catalog writes stripped client-side.** The Users preferences updater deliberately omitted
  `workspaceRoles` so a plain Preferences save by a non-admin could not ship the privilege-bearing
  field — but the Roles editor wrote through that same updater, so `PUT /api/users/config/preferences`
  persisted only `requireEmailVerification` + `defaultViewLayout` and every created/edited role
  vanished on reload.

  The catalog now has its own write: `useUserWorkspaceRolesMutation` (app) →
  `useUserWorkspaceRolesMutation` (IAM host) used by `useRolesPermissionsController` and
  `useCreateWorkspaceRole`; Preferences saves still strip the field.

Pinned by `usePermissions.test.ts` (admin/super_admin get setup edit; a non-admin without the grant
stays read-only) and `rolesCatalogWrite.test.tsx` (role saves go through the catalog writer and never
through the stripping updater). Verified end to end: the created role now persists in
`user_module_preferences.workspaceRoles` and `form-smoke.spec.ts` passes (2/2).

### Combined local CI (final)

`TZ=UTC pnpm ci:local --with-db` on Node 24.23.0 (`.nvmrc` parity) — **passed in 873s**, with no
skips other than the ones that are structurally excluded from the local runner:

| Phase | Result |
| --- | --- |
| Frozen install, dependency audit, shared build | pass |
| Every gate (module boundaries, topology, web-app isolation, package boundaries, routes inventory, module exports, docs, code norms, money safety, path case, DB projections, form architecture, shared UI, ratchet baselines) | pass |
| Prettier + full typecheck + ESLint | pass |
| All module/UI/FE/core unit suites with coverage (incl. `mod-analytics`, which builds the new dashboard insights toggle test) | pass |
| Tenant + platform coverage ratchets | pass |
| DB integration (`backend-db`) | **105 files / 608 tests pass, 1 skipped** |
| RLS (`+rls`) | **7 files / 40 tests pass** |
| Sessions / finance / accounting integration coverage ratchets | held (sessions 48.60% / 54.99% / 39.58%) |
| Production build + bundle / boot-closure / PWA / deploy-artifact / production-serving-parity budgets | pass |

Structurally excluded from `ci:local` (unchanged): `package-dist` (main-only), release provenance and
workflow lint (cloud-only), dependency review (PR diff API), Lighthouse (`--with-lighthouse`) and the
Playwright suite (`--with-e2e`). The full Playwright suite was executed separately on an isolated
PostgreSQL and passed 111/1-skipped/0-failed, and Lighthouse mobile + desktop passed (3 runs each)
against the production preview.

### Known limits / deferred

- The composer is channel-specific by design; a recipient without the chosen channel address is
  dropped by the composer’s existing eligibility check (with its “some recipients skipped” warning).
- The students audience targets the student contact (same as `students.resolve` /
  `NotifyGuardiansButton`), not a separately chosen guardian.
- No pagination on the recipients response: it is the audience roster, bounded by the session’s
  enrollments; very large sessions produce a correspondingly large (but single) response.
