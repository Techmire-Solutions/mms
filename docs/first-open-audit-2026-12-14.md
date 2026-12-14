# First-Open Audit — Every Form and Drawer

**Date:** 2026-12-14
**Scope:** tenant modules under `packages/modules/*/src/frontend`, the platform console, and the shared overlay shells (`FormModal` / `Modal` / `DetailDrawerShell` / `Sheet` / `Drawer`).

## Definition

"First open" means the first paint after an overlay's `open` flips true, including:

- the lazy-chunk window (Suspense fallback before the component code loads);
- the detail-hydration window (a drawer or edit form opened from a lean directory row);
- the first open after closing, or after switching to a different record.

Invariants checked for each surface: state seeded on the first render (no stale frame, no leaked draft), loading vs empty vs error handling for first-open queries, submit readiness, initial focus and focus return, loading-fallback geometry, and first-render runtime errors.

## Inventory and coverage

The machine inventory (`pnpm run forms:inventory` → `docs/forms-inventory.md`) now covers every module frontend, not only the console trees: **205** form-like `.tsx` files, **74** files with a `FormModal` (**75** tags), **70** write surfaces. Record drawers additionally cover all 27 `DetailDrawerShell` consumers. Modules with no form/drawer surfaces: `documents`, `audit`; `notifications` is list-only.

Coverage was static review of every overlay surface per module, grouped as academic, finance, CRM/ops and platform. The deep findings below are those that survived the review; clean surfaces are listed in the inventory and were not changed.

## Findings

### P1 — fixed

| # | Surface | Defect | Resolution |
|---|---|---|---|
| F1 | Contacts edit (`ContactForm`) | The edit form seeded from the lean list projection (child collections omitted as `[]`), Save re-enabled once the hydration query stopped loading, and the hydrate-and-rebuild path was skipped whenever the user had typed. Saving in that window could clear stored education/experience/skills/bank-details/attachments/activities; a hydration failure did the same. | Edit body and Save now wait for the full record; loading and retry-on-error states are shown; the draft is reseeded from the full record during render (no stale frame); the dirty-skip rebuild path was removed. `formError` and an unfinished avatar crop are cleared per open session. |
| F2 | Platform impersonation dialog | The component stayed mounted with its state; a previous success/handoff URL and a previously typed password reappeared for the next user. | The dialog body is mounted only while open, so local state and the mutation result are fresh on every open and the password is not retained. |
| F35 | Examinations create form (`New Exam`) on a direct `/examinations` visit | The shared academic-catalog picker (`AcademicCatalogSelect`) resolves the sessions host for subjects and quick-create. The examinations route mounted only the examinations host, so a direct visit (or arriving from the sidebar without ever visiting Sessions) threw `Sessions host is not configured` during the form's first render and the dialog never opened. | `ExaminationsHostBridge` now mounts the route-scoped sessions host as well; the shell pays for neither host outside their routes. A production-mode regression test asserts the examinations bridge configures the sessions host. Live re-check: Create Exam opens with its subject picker. |
| F36 | Authenticated module routes (Hasanat issuance, audit actor) | Tenant auth bound the user id with `AsyncLocalStorage.enterWith` only after its awaits. Fastify captures the handler's context when the hook starts, so `getRequestUserId()` was null inside route handlers: Hasanat card issuance (which requires an actor) returned HTTP 500, and many module writes recorded `system` in the audit trail. | `authenticateTenant` now opens a mutable request-user scope synchronously before its first await, and verification fills that same scope. Handlers see the verified actor. Guarded by `requestContext.test.ts`, `tenantAuthGuard.test.ts`, and live Hasanat API seeding in the first-open drawer spec. |

### P2 — fixed

| # | Surface | Defect | Resolution |
|---|---|---|---|
| F3 | All desktop drawers | Initial focus landed on the first header action (Delete in platform messaging; Edit/Delete in the contact drawer). Opening a drawer could arm a destructive control for Enter. | Shared dialog/drawer shells focus the panel itself (`tabIndex=-1`), announcing the accessible name. Explicit `autoFocus` fields and consumer handlers still win. |
| F4 | All form dialogs | Initial focus landed on the header close button (or first header action) instead of the dialog. | Same shared panel-focus policy as F3. |
| F5 | Mobile drawers (vaul bottom sheet) | `autoFocus` defaulted to false, so focus never entered the `aria-modal` panel. | `DetailDrawerShell` now supplies an open-auto-focus handler for the vaul branch as well. |
| F6 | Lazy drawer fallbacks | Generic skeleton was hard-coded to a 24rem end sheet while real drawers are `md`/`lg`/`2xl` and become bottom sheets on mobile. | `ModuleDrawerLoadingSkeleton` renders the real `DetailDrawerShell` with skeleton children and accepts `size`/`side`; callers pass the matching geometry. |
| F7 | Lazy overlays in billing, obligations, contacts, sessions, examinations, enrollment, messaging, attendance, hasanat, faculty, students and the shared composer launcher | Several override boundaries used `fallback={null}` or an `sr-only` node, so a cold chunk showed a dead click and then popped in. | Every overlay boundary now shows the shared shaped modal or drawer fallback (`ModuleOverlayLoadingFallback` / `ModuleDrawerLoadingSkeleton`), sized to the incoming panel. |
| F8 | CSV import dialogs (tasks, contacts, messaging, users, and every module using `StandardModuleCsvImportDialog`) | Reopening restored the previous file, rows, progress and completed-job panel because the hook state lived in the always-mounted wrapper. | The shared dialog resets on each open transition; an import still in flight keeps its progress when reopened mid-job. |
| F9 | Obligation voucher drawer | Loading/error shells were `2xl` while the loaded shell was `3xl`, jumping width on data arrival. | One `3xl` shell is used for loading, error and loaded states. |
| F10 | Contacts form | Always-mounted form reset in an effect (previous contact painted first) and leaked `formError` and an unfinished avatar crop across opens. | Open/record changes reseed during render using `useIdentityReset`; `formError` clears on open; the crop clears per form session. |
| F11 | Contact detail drawer | The lean summary was painted as empty education/experience/skills tabs until hydration resolved; hydration failure stayed silent. | The view model exposes loading/failed/retry; the drawer shows a skeleton, then a retryable error, instead of empty tab bodies. |
| F12 | Accounting fiscal-year modal | Always-mounted modal reset in `useEffect`, so reopening for another year painted the previous year before correcting. | Render-phase identity reset. |
| F13 | Close fiscal-year modal | The retained-earnings required error rendered before any interaction whenever no account was selected (including while accounts loaded). | The error appears only after a close attempt; Save stays disabled until an account is chosen. |
| F14 | Section staff panel | "No staff assigned" empty state rendered while the staff query was loading. | Loading status precedes the empty state. |
| F15 | Section split modal | "No students" empty state rendered while the enrollments collection was loading. | A query-status host helper gates the roster empty state on loading. |
| F16 | Session faculty form | The faculty select offered only "None" while its list loaded, and Save surfaced a validation error; the preselected member was lost. | Loading option + loading-gated Save; the first eligible member is adopted when the list arrives. |
| F17 | Session rollover modal | The required-name validation banner rendered on first open before interaction. | The banner is gated on `isDirty`; Save stays disabled while invalid. |
| F18 | Question bank question form | Always-mounted RHF form reset in an effect, painting blank fields on the first edit frame. | The form is keyed by target identity so it mounts with the correct defaults; the reset effect was removed. |
| F19 | Attendance excuse form | The panel's "New" toggle closed the form without the close path, so a cancelled draft (and uploaded certificate) reappeared on the next open. | Draft, errors and the uploaded certificate are cleaned up when the form is not open. |
| F20 | Platform workspace modules dialog | Toggles could be discarded by Escape/outside-click with no dirty guard. | `isDirty` is derived from the selected vs current modules and wired to `FormModal`. |
| F21 | Platform LLM config dialog | A masked server key was seeded into the key field, making every edit open dirty; Test sent the mask as the real key; Save would wipe the stored secret when the field was left blank. | Masked keys seed as blank with the existing "keep saved" placeholder; Save retains the stored secret when untouched; the server test resolution prefers the stored secret over a mask. |
| F22 | Platform AI drawer | Hand-rolled dialog had no focus trap, initial focus, focus return, scroll lock or inert background. | Rebuilt on the shared `DetailDrawerShell` (Radix focus trap, Escape, scroll lock, focus return, labelled close, panel initial focus). |
| F23 | Obligations Wakala form | Wizard footer hardcoded "Back"/"Next" in English. | Both labels use existing translated keys (`common.previous`, `common.next`). |
| F24 | Payment detail drawer | Raw amount (`1200.3`) and ISO date on first open. | Uses the shared document-amount and date formatters; a missing student name renders `—` instead of English "Student". |
| F25 | Workshop create | A create opened before the Setup preferences resolved kept blank completion criteria permanently. | Create is gated (button disabled and action guarded) until the preferences query settles. |
| F34 | Sessions detail drawer after an edit | The update mutation seeded the session-detail cache with `{ session: saved }` while the detail resolver reads the unwrapped `Session` (`data.id`). After any update, the drawer resolved no session and showed "Failed to load sessions"; the canceled invalidation refetch left the bad shape in cache. | The mutation now seeds the detail cache with the unwrapped session under the key matching `deletedAt` (`active`/`deleted`). Regression tests cover both keys; the `sessions-lifecycle` E2E passes again. |

### P3 follow-ups — resolved in the polish pass

| # | Finding | Resolution |
|---|---|---|
| F26 | Platform `ContactFormModal` hardcoded `isDirty` to true and had no error channel for a failed save. | Fixed — dirty is derived from the seed draft, a rejected save shows a banner and keeps the dialog open, and the modal is keyed per record. |
| F27 | Platform contact import looped mutations with no mid-way failure mapping (partial import). | Fixed — `importContactRows` reports imported/failed/remaining rows; successful rows are removed, failed rows stay for retry, and the dialog shows a partial summary plus row errors instead of closing. |
| F28 | Platform compose and finance option lists had no first-load loading/empty affordance. | Fixed — compose shows contacts loading/error/retry and a send-failure banner; invoice fee structures and generate-invoice sessions show loading/error affordances, and generate Save waits for the sessions list. |
| F29 | Distribution detail rendered raw status/date and an English "Recipient" fallback. | Fixed — translated `hasanat.status.*` label, shared `formatDate`, and `—` fallback. |
| F30 | Analytics saved-reports dialog kept the previous draft name on reopen. | Fixed — the save dialog clears name/errors on every open. |
| F31 | Platform LLM "Apply changes" is local-only until the panel Save and has no pending state. | Accepted design — the modal stages a draft; the settings panel owns the persisted write and its OCC token. No per-modal pending state is added. |
| F32 | `useFormModalLayout` non-tab progress appears one frame after open. | Not reproducible — `useDomFormProgress`'s `containerRef` is never attached in `FormModal`/`Modal`, so DOM-derived progress never renders and no frame shift exists. Activating the dormant feature is out of scope. |
| F33 | Contacts sync panel kept `retryError` across reopen. | Fixed — the open transition clears `retryError`/`retryingId` alongside the conflict list. |

### Post-P3 hardening — page/shell-level lazy overlays

The lazy-overlay guard now also catches shell/page-level lazy overlay components (name signal: `Modal|Drawer|Dialog|Palette|Sheet|Overlay|Composer|Wizard`), not only overlay-named layer files. It found exactly two remaining real hits, both fixed with a lightweight `ModuleOverlayBusyFallback` (spinner + `role="status"`; no `Modal`/`DetailDrawerShell` imports, so the lazy overlays stay out of the boot closure):

- `AppLayout`'s lazy `CommandPalette` fallback.
- `useSessionTimeout`'s lazy `SessionTimeoutModal` fallback.

Charts, routes, toasters and devtools keep their null fallbacks; the name signal intentionally does not match them.

### Live first-open walk (2026-12-14)

Logged into the persistent UI/UX review tenant (`uiuxreview6765403787`, seeded with 20 contacts/students/faculty/invoices and a session) and, at 1440px, opened the primary create surface for every tenant module plus the first record drawer where a row existed:

- **Create overlays opened with focus inside** for contacts, students, faculty, sessions, finance, accounting, enrollments, users, tasks, workshops, hasanat, question bank, obligations and examinations. The lazy first-open fallback was observed before the form loaded for students, faculty, finance and obligations (expected behavior).
- **Messaging:** the primary CTA is a channel dropdown; choosing a channel opened the composer dialog with recipient selection.
- **Attendance:** Mark Attendance is an inline operations tab, not an overlay; the inline forms were covered statically and by unit tests.
- **Detail drawers opened with focus inside** for contacts, students, faculty, sessions, finance and users — the modules with seeded records. Remaining modules had no rows in this tenant, so their drawers were covered by static review and unit tests, not this live walk.
- The walk surfaced **F35** (fixed during the walk); the examinations create form then opened normally.
- Local evidence (gitignored): `e2e/.logs/first-open-walk-2026-12-14/results.json` plus per-module PNGs.

### Live first-open drawer sweep (2026-12-14)

The previously unseeded drawer modules now have fresh-tenant Playwright coverage:

- `e2e/tests/tenant/first-open-drawers.spec.ts` (`@local-only`) seeds tasks, workshops, question bank, obligations, hasanat and the accounting accounts through the authenticated API (including the complete wakala split the obligations receipt needs); examinations use the existing `seedExamForE2e` fixture. It deep-links to `/tasks`, `/workshops`, `/question-bank`, `/obligations`, `/hasanat-cards` and `/examinations`, opens the first record drawer in each, and asserts the seeded content, accessible name, focus inside the drawer and clean Escape close. The examinations step also re-opens **New Exam** and checks its Subject picker — the live guard for F35.
- `e2e/tests/tenant/tenant-operations-flow.spec.ts` now opens the enrollment (Jane Doe), message-log and accounting journal-entry drawers immediately after the helpers that create those records.
- Result: all nine previously unseeded modules (accounting, enrollments, tasks, workshops, hasanat, question bank, obligations, examinations, messaging) now have a live first-open drawer check.

### Decisions

- **Registration-link create** can still save the schema-default link; requiring a title is a product decision, so behavior is unchanged. Enter-to-submit on a pristine form is standard form semantics and is not treated as a defect; the modals where this only surfaced a validation message were left as-is.
- **Contact edit and detail** intentionally wait for the full record (a loading state replaces the form/drawer body). This matches the existing sessions summary→detail pattern.
- **New copy:** no i18n keys were added; all new states reuse existing keys (`common.loading`, `contacts.loadFailedHint`, `contacts.detail.loadFailed`, `common.previous`, `common.next`).

## Verification

- `pnpm typecheck` — 56/56 passed.
- `pnpm lint` — 31/31 passed.
- `pnpm run check:forms` — clean; inventory regenerated at 205 form-like files / 70 write surfaces; new `lazyOverlayWithoutFallback` metric 0/0.
- `pnpm run check:i18n` — all locales complete; English core split up to date.
- `pnpm run check:shared-ui` — clean (730 files scanned).
- New tests: `packages/fe-core/src/components/Modal.focus.test.tsx`, the extended `DetailDrawerShell.test.tsx`, and `StandardModuleCsvImportDialog.test.tsx` (8 tests passed).
- Focused regressions: contacts (4), IAM impersonation modal (3), accounting modal suite (5), sessions staff/rollover/faculty (7), question-bank form (5), attendance excuse (3), platform LLM controller + AI drawer (4) — all passed.
- Full frontend suites re-run after the changes: fe-core (666), tenant-web (1624 passed / 2 skipped), platform-web (1252), contacts (548), sessions (181), accounting (395), billing (72), obligations (118), attendance (138), question-bank (83), workshops (44), enrollments (89), examinations (114), messaging (132), hasanat (83), students (261), faculty (276), IAM (152) — all passed.
- E2E: `form-smoke` (forms, create/edit/validation/discard) — 2 passed; `sessions-lifecycle` (drawer re-open after an edit) — 1 passed after the F34 cache fix.
- F34 regression: `useSessionMutations.test.tsx` now asserts the detail cache holds the unwrapped session for both the active and archived (`deleted`) keys; the sessions frontend suite stays green.
- P3 polish tests (15 added/updated): platform `ContactFormModal` (2) and `importContactRows` (3); compose modal (5 total); invoice form (6 total); generate-invoices dialog (2 new); distribution detail (3 total); saved reports (4 total); contacts sync panel (2 total). Affected suites (platform-web, billing, hasanat, analytics, contacts) pass.
- P3 gates: `pnpm typecheck` 56/56, `pnpm lint` 31/31, `check:i18n` complete, `check:forms` clean.
- P3 E2E: `form-smoke` — 2 passed.
- Post-P3 hardening: broadened guard reports `lazyOverlayWithoutFallback: 0`; `tenant-web` full suite passes (AppLayout 3 tests, useSessionTimeout 4 tests included); `check:boot-closure` stays within budget after the light fallback (entry 188.3 KiB / 48 chunks, authenticated 495.9 KiB / 229, home 402.3 KiB / 196). Module sweeps: `responsive-authenticated` — 25 passed (all tenant module routes at mobile/tablet/desktop + RTL); `tenant-operations-flow` — 1 passed (faculty, finance, sessions, enrollments, messaging, accounting, users flows).
- Live first-open walk (tenant above): 15 primary create surfaces opened (14 overlay forms plus the messaging channel composer) and 6 populated drawers; focus was inside the overlay in every case; examinations was initially broken (F35) and passed on re-check after the host fix. `ModuleHostScope.test.tsx` — 10 tests passed (including the production-mode sessions-host regression); typecheck, lint and the full tenant-web suite pass after the fix.
- First-open drawer sweep specs: `first-open-drawers.spec.ts` — 1 passed (six modules + New Exam guard; all records seeded through authenticated API routes); `tenant-operations-flow.spec.ts` — 1 passed (including the new enrollment, messaging and accounting drawer checks). Typecheck 56/56 and lint 31/31 after adding the helpers/spec.
- F36 regression: `packages/db/src/__tests__/requestContext.test.ts` — 2 passed; `tenantAuthGuard.test.ts` — 12 passed; the first-open drawer spec now seeds hasanat via `POST /api/hasanat/distributions` and passes. A fresh-tenant audit query after that run shows the acting user id (not `system`) on `hasanat_distributions`, `accounting_accounts`, `obligation_collections`, `questions`, `workshop_events` and `tasks`.

## Follow-ups

1. Platform-console first-open drawer coverage was not part of this tenant sweep; it remains covered by its existing unit/E2E tests.
2. F31 (platform LLM draft staging) and F32 (dormant DOM progress) are closed as decisions; revisit only if the product wants immediate per-modal persistence or the progress feature activated.
