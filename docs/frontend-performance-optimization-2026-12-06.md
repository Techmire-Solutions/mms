# Frontend page-speed optimization — 2026-12-06

Scope: every authenticated tenant page (`apps/tenant-web` + `packages/modules/*/src/frontend`),
the platform console (`apps/platform-web`), and the shared shell/query/API layers that page load
touches. This round targeted **what every page downloads before it can render**, plus per-page
request waterfalls. Numbers are measured from production Vite builds, not Lighthouse lab runs.

## Measurement method

1. `pnpm --filter mms-tenant-web build` / `pnpm --filter mms-platform-web build`.
2. Walk `dist/.vite/manifest.json` from the `index.html` entry (static `imports` closure) and from
   `assets/AppLayout-*.js` (authenticated tenant shell closure).
3. Sum the emitted files per closure; gzip each file (`zlib.gzipSync`) and sum. Raw bytes are what
   the browser parses; gzip is what it transfers.

## Results

### Authenticated tenant shell (paid by the first page of every session)

| Measure                      | Before      | After       | Delta           |
| ---------------------------- | ----------- | ----------- | --------------- |
| Shell closure, extra JS      | 2,724 KB    | **1,205 KB**| **−1,519 KB raw** |
| Shell closure, extra gzip    | 830 KB      | **398 KB**  | **−432 KB (−52 %)** |
| Shell closure, extra files   | 348         | **270**     | −78 chunks      |
| Entry closure (public/login) | 437 KB gz   | 439 KB gz   | +2 KB (boot prefetch helpers) |

The shell closure is now 837 KB gzip total including the 439 KB entry closure (was 1,267 KB).

### Tenant module pages (incremental JS over the entry closure)

| Page        | Before raw | After raw | After gzip |
| ----------- | ---------: | --------: | ---------: |
| Contacts    | 1,787 KB   | 1,179 KB  | 381 KB     |
| Faculty     | 1,781 KB   | 1,172 KB  | 374 KB     |
| Messaging   | 1,700 KB   | 1,091 KB  | 347 KB     |
| Hasanat     | 1,671 KB   | 1,060 KB  | 338 KB     |
| Enrollments | 1,677 KB   | 1,069 KB  | 335 KB     |
| Attendance  | 1,610 KB   | 1,002 KB  | 314 KB     |
| Tasks       | 1,473 KB   | 1,391 KB  | 424 KB     |
| Students    | 1,754 KB   | 1,145 KB  | 366 KB     |

Contacts/Faculty/Messaging/Hasanat/Enrollments/Attendance no longer include the 528 KB
`vendor-charts` chunk. Tasks still loads it on its Reports tab (the tab itself is lazy; the chart
chunk is only fetched when that tab opens).

### Platform console entry closure

| Measure                    | Before      | After       | Delta          |
| -------------------------- | ----------- | ----------- | -------------- |
| Entry JS, raw              | 1,768 KB    | **1,411 KB**| −357 KB        |
| Entry JS, gzip             | 491 KB      | **402 KB**  | **−89 KB (−18 %)** |
| Chunks                     | 31          | 29          | −2             |
| `vendor-motion` in closure | yes (34 KB) | **no**      | removed        |
| `tsRest` in closure        | yes (75 KB) | **no**      | removed        |

## What changed

### Shared shell / cross-cutting

- **Report bindings are lazy** (`apps/tenant-web/src/tenant/components/lazyModuleReports.tsx`):
  every host provider now binds `ModuleReports`, `ModuleReportsTier`, `KPISummary`,
  `ReportChartCard`, `ReportDataGridContainer` and `PinnedWidgets` through `React.lazy` + a
  Suspense skeleton instead of static imports. Reports tabs still render them, on demand.
- **Analytics host scoped to its consumers** (`providers/AnalyticsHostScope.tsx`,
  `providers/ReportAnalyticsHostScope.tsx`, `lib/routing/moduleRegistry.ts`, `ModuleHostScope.tsx`):
  the analytics host binds the
  dashboard widget registry, report adapters and chart primitives. It is no longer mounted by the
  shell; the Home route loads it with `DashboardPage`, and the lazy Reports components load it
  alongside the report chunk. This removed Recharts (528 KB raw / 147 KB gz), the dashboard widget
  graph and report adapters from every non-dashboard page.
- **`StatCard` sparkline lazy** (`packages/fe-core/src/components/StatCard.tsx`): the only Recharts
  dependency of the KPI card was a 40 px sparkline that tenant pages never pass. It now loads only
  when `sparklineData` renders.
- **`use-sync-external-store` grouped with React** (`apps/*/src/lib/vendorChunks.ts`): the ~3 KB
  primitive used by TanStack Table was hoisted into `vendor-charts`, so a table-only page fetched
  the whole chart runtime. It now lives in `vendor-react` (already in the entry closure).
- **Dashboard invalidation observer guard** (`lib/tenant/invalidateModuleQueries.ts`): realtime
  collection events no longer invalidate the 10-section summary when nothing observes it.
- **`Intl.DateTimeFormat` cache** (`packages/contracts/src/core/dateFormatBounds.ts`): formatter
  construction is reused per timezone instead of per render on ~18 attendance/branding consumers.

### Tenant requests and boot

- **Notification bell requests a summary subset** (`useTenantNotifications.ts` + `dashboard.contract.ts`
  + `apps/api/src/routes/tenant/dashboard/index.ts`): the badge asks for
  `sections=students,finance,attendance` and stops polling (`refetchInterval: 0`). The server
  intersects the subset with the caller's readable modules and caches per section set, so a
  restricted role never triggers another module's aggregate.
- **Boot prefetch** (`apps/tenant-web/src/App.tsx`, `lib/routing/routePrefetch.ts`): once the
  session is known, the module-access snapshot and the current route chunk start loading before
  the lazy route tree mounts, removing one serial round-trip from authenticated first paint.
- **Contacts config gated by permission** (`ContactConfigContext.tsx`): its three config requests
  no longer fire on every page for roles without contacts read.
- **Finance lists gated by sub-tab** (`useFinancePageController.ts`): invoices and payments each
  fetch their 100-row page only when visible.
- **Attendance filter derivations memoized** (`AttendanceFilters.tsx`).
- **Hasanat charts lazy** (`HasanatDashboard.tsx` + new `HasanatDistributionChart.tsx`): the KPI
  strip paints before the donut's Recharts chunk streams in.

### Platform console

- **Render first, chrome second** (`main.tsx`, `index.html`, `public/theme-init.js`): React no
  longer waits for `/api/public/platform-branding` before mounting. Cached branding is applied
  synchronously, the live branding hydrates after first paint, and a theme-aware boot skeleton +
  pre-paint theme script replace the blank white root.
- **Duplicate provider removed** (`App.tsx`): `PlatformAuthProvider` was mounted twice (App and
  `ApexRoutesWithSuspense`). The outer mount is gone.
- **Motion off the entry path** (`App.tsx`, `ApexRoutes.tsx`, `PlatformAuthForm.tsx`): the console
  mounts `MotionPreferences` only inside authenticated console groups; the login/2FA form uses a
  CSS animation from `tw-animate-css` instead of `framer-motion`.
- **Dashboard charts lazy** (`PlatformDashboard.tsx`): Recharts loads behind a Suspense skeleton
  after KPIs.
- **One header instance** (`PlatformPageShell.tsx` + `AppShell.tsx`): the same responsive header
  element is passed to both slots and `AppShell` renders it once (reference-equality opt-in), so
  the workspace/health/notification queries and timers are no longer duplicated.
- **On-demand header queries** (`PlatformWorkspaceSwitcher.tsx`, `usePlatformWorkspaces.ts`,
  `useOmniCommandRegistry.ts`): the workspace list and command palette fetch only when opened.
- **Route prefetch + chunk prewarm** (`platform/routes/routePrefetch.ts`,
  `PlatformSidebarNav.tsx`, `ApexBootPrefetch.tsx`): sidebar hover/focus warms console chunks, and
  the shell + dashboard chunks start downloading as soon as a platform session exists.
- **Module preload re-enabled** (`apps/platform-web/vite.config.ts`): the platform app has no
  service worker (legacy ones are evicted), so preload hints are safe and remove a discovery
  round-trip per lazy route.

### Backend (page-latency side)

- **Workspace timezone cache** (`packages/db/src/workspaceTimezone.ts`): `findWorkspaceTimezone`
  delegates to the cached `loadWorkspaceRow` instead of issuing an uncached primary-pool query from
  ~50 call sites.
- **Accounting monthly chart bounded by date** (`accountingRepositoryMetrics.ts`): the six-month
  series now has a date lower bound, so the `(workspace, status, date)` index serves it instead of
  scanning the tenant's whole posted journal.

## Verification

```bash
pnpm typecheck          # 56/56 packages ✅
pnpm lint               # 31/31 tasks ✅
node scripts/check-bundle-budget.mjs   # 10.78 MB total / 3.11 MB gzip ✅
node scripts/check-pwa-precache.mjs    # 81 entries / 1.99 MB precache ✅
node scripts/check-migration-hygiene.mjs --base HEAD   # snapshot + lock_timeout ✅
node scripts/check-migration-indexes.mjs               # no new blocking index builds ✅
pnpm ci:fast                                           # affected gates + all module/frontend/backend suites ✅ (368 s)
pnpm --filter mms-tenant-web build     # ✅
pnpm --filter mms-platform-web build   # ✅
```

Focused suites re-run green: tenant `App`, `TenantRoutes`, host bridges, realtime invalidation,
notification hook, layout; analytics dashboard summary query; API dashboard summary service;
accounting metrics; contracts date formatting; platform `App` + shell (41 tests); be-core auth
guard + account-deletion cache; contacts use cases; faculty soft-delete/restore; notifications
repository; DatePicker (36 tests).

## Round 2 (same day) — request-path and API-latency pass

- **Faculty tombstone probe cached** (`packages/be-core/src/auth/accountDeletionCache.ts`, auth pipeline):
  the auth guard's `isAccountSoftDeleted` check used to open its own `withTenantRead` transaction on
  **every authenticated API request** (~4 round-trips). It is now a Redis flag read in the existing
  batched auth pipeline; a miss probes once and caches for 60 s, and faculty soft-delete/restore
  clear the key in every instance.
- **Dashboard summary no longer runs the duplicate scan** (`contactAnalyticsUseCases.ts`): the
  composite summary (read-only transaction) now uses a cached-only pair count, so a cold cache can
  no longer trigger a full-tenant `UNION` scan + hydration + pair finding every 30 s.
- **Notification badge anti-join + index** (`tenantNotificationsRepository.ts`, migration 0282):
  the unread count uses `NOT EXISTS` over the receipt PK instead of a `LEFT JOIN … IS NULL`, and the
  permission-audience branch gets `(workspace_subdomain, audience_permission, created_at DESC)`.
- **`DatePicker` calendar lazy** (`packages/fe-core/src/components/DatePicker.tsx`): the calendar
  grid (react-day-picker) is behind `React.lazy`; the DatePicker chunk dropped 96 KB → 16 KB raw,
  and pages that only render filter bars/forms save ~22 KB gzip each.
- Final shell extra JS: **1,205 KB raw / 398 KB gzip (−52 % vs the 2,724 KB / 830 KB baseline)**.

## Round 3 (same day) — Work-tab query shape

- **Widget aggregates: 2 statements → 1 per widget** (`contactRepositoryWidgets.ts`,
  `studentRepositoryWidgetsAggregate.ts`): `count`/`percentage` widgets now read the filtered total
  from `sum(count(*)) over ()` on the grouped chart statement instead of issuing a second
  `count(*)` scan; numeric `sum`/`avg` widgets read `sum(sum(x)) over ()` / `sum(count(*)) over ()`
  from the chart rows instead of a separate ungrouped aggregate. A Contacts Work tab with six
  widgets dropped from 13 statements to 7; Students follows the same shape.
- **Journal list reversal lookup batched** (`accountingRepositoryListEntries.ts`): the correlated
  `SELECT … LIMIT 1` per row (12–500 per page) is replaced by one page-scoped `reversal` query
  matched on `source_id`/`reversed_ref`; migration 0283 adds the partial
  `(workspace_subdomain, reversed_ref)` index the second arm needed.
- No frontend bundle changes this round; the round-2 payload numbers above still hold.

## Round 4 (same day) — dashboard request ellipsis

- **Sessions report-aggregates request removed from Home** (`sessionRepositoryList.ts`,
  `moduleCommandMetricsAcademic.ts`, `useDashboardPageController.ts`): the dashboard banner only
  needed the first two class time windows. `todaySessionTimes` is now part of the sessions section
  of the composite summary (one small DISTINCT query on today's timetables), so the home page no
  longer calls `/api/sessions/report-aggregates` and no longer transfers its capacity/trends/
  completion payload.
- No bundle changes; the round-2/3 payload and statement-count numbers still hold.

## Round 5 (same day) — RLS scope reuse

- **Nested `withTenant` calls reuse the active transaction's RLS scope**
  (`packages/db/src/tenant-context.ts`): the context now records the tenant + access mode it
  applied when it opens a transaction, and a nested call requesting the same tenant and access mode
  (with no custom timeouts) runs directly on that transaction instead of capturing the GUCs,
  re-applying them, and restoring the previous scope — three round trips per nested read. The
  composite dashboard summary makes ~15 such nested reads, so a cold dashboard load drops ~45
  round trips. Different tenant, different access mode, or explicit timeouts still take the
  original capture/re-apply/restore path (covered by new tests).
- No frontend or bundle changes this round.

## Round 6 (same day) — dashboard section concurrency + brand snapshot cache

- **Dashboard sections run in bounded parallel transactions**
  (`dashboardSummaryService.ts`): the ten independent aggregates are executed three per chunk with
  `Promise.all`, each in its own short read-only transaction (10 s statement timeout) instead of
  being awaited sequentially on one connection. Wall time becomes roughly max(chunk) rather than
  the sum, and the pool sees at most three dashboard connections per request. A new test pins the
  concurrency to exactly three.
- **Branding snapshot no longer re-parses localStorage on every render**
  (`apps/tenant-web/src/tenant/hooks/useBranding.ts`): `getSnapshot` now reuses the cached snapshot
  until a store event bumps a revision; the serialized comparison only runs after an actual update.
  The revision cache is disabled with no subscribers (server renders) and cleared on the last
  unsubscribe, so tenant branding cannot leak across SSR requests/mounts.

## Round 7 (same day) — all widget aggregates merged

- **Every module widget aggregate now runs one grouped statement per widget** (faculty,
  examinations, hasanat, enrollments, sessions, finance — completing contacts/students from round 3):
  the card value and the "matched" count come from the same GROUP BY statement via
  `sum(count(*)) over ()` / `sum(sum(x)) over ()`, and the chart is the same result set truncated
  by `LIMIT`. Finance (up to 32 widgets per request) drops from three statements per widget to one;
  the other modules drop from two to one. Window aggregates are evaluated before `LIMIT`, so a
  top-N chart cannot under-count the card.
- Finance's `matchedCount` (the custom card's "x of y matched" text) is now a window total on the
  same statement rather than a separate pre-scan.
- No bundle changes.

## Round 8 (same day) — platform ts-rest off the boot path

- **The platform console no longer parses the ts-rest client to render login/2FA/setup.**
  `usePlatformSetupStatus`, `usePlatformAuthActions` and `usePlatformSessionTimeout` now load
  `@/lib/api` with `await import()` at call time. The `ApexRoutes` static closure dropped from
  ~507 KB to 432 KB gzip and no longer contains `tsRest`; the client chunk is fetched only when the
  setup-status query or an auth action actually runs (immediately after mount for apex setup checks,
  on submit for login/reset).
- Entry closure: 1,412 KB raw / 404 KB gzip (38 chunks), `tsRest` absent.
- Verified by rebuilding `mms-platform-web` and walking the manifest closure.

## Round 9 (same day) — audit export key batching

- **Audit export loads subject keys once per page** (`subjectKeyService.ts`,
  `auditQueryAdapter.ts`): the export previously called `decryptSubjectAuditState` per encrypted
  state, which resolves the subject envelope key with one query per row (up to 2,000 queries for a
  1,000-event export). The page now collects the distinct subject ids, loads every envelope key in
  one `IN (…)` query (`getExistingSubjectKeysBatch`) and decrypts locally
  (`decryptSubjectAuditStateWithKey`). Same output, including the `[DATA_SHREDDED]` marker.
- New unit tests cover subject-id parsing, plaintext passthrough, shredded/missing-key output and a
  ciphertext round-trip with a pre-loaded key.

## Round 10 (same day) — report/auth scan trims

- **Cash-flow counterpart query restricted to cash-bearing entries**
  (`accountingReportCashFlowSections.ts`): an `EXISTS` on the entry's cash legs means the loader only
  fetches counterpart lines for entries that actually have a cash movement, instead of reading every
  non-cash journal line in the date window and discarding most.
- **RBAC cold-fill uses a minimal projection** (`tenantUserRepositoryHydrate.ts` + `rbacService.ts`):
  the role matrix load no longer selects `password_hash`/`profile_json` for every workspace member on
  the cache-miss auth path; it reads only id/role/deletedAt/mustChangePassword.
- **Students metrics drop the non-immutable cast** (`studentRepositoryListMetrics.ts`):
  `registered_date::timestamptz` is replaced by a date-boundary comparison (with a createdAt
  timestamp fallback only when the date is null), so the date index remains usable.

## Round 11 (same day) — notification badge in one query

- **Notification list and unread badge share one statement**
  (`tenantNotificationsRepository.ts`): the shell's notification query adds
  `count(*) FILTER (WHERE read.user_id IS NULL) OVER ()` to the list query, so the window total is
  computed over the full visible 90-day set before `LIMIT` and the separate unread-count scan is
  gone. Every page saves one indexed-but-bounded scan when the bell mounts.

## Round 12 (same day) — widget query dedupe

- **Identical widget configurations now run once per request**
  (`groupIdenticalWidgetQueries` in `@mms/contracts`): repositories group queries that differ only
  by `id` (order-insensitive serialization of every other field), compute one grouped statement per
  distinct configuration, and fan the same result back out to each widget id. Wired into contacts,
  faculty, examinations, hasanat, enrollments, sessions, students and finance (question bank already
  batches its value query; attendance uses a different shape).
- New contract unit tests cover id-only duplicates, differing filters, and object-key-order
  insensitivity.

## Round 13 (same day) — primary-admin lookup ranks in SQL

- **Platform workspace list no longer hydrates every member to pick one admin**
  (`workspaceAdminUserRepository.ts`): `getWorkspaceAdminEmailsMap` now uses `DISTINCT ON
  (workspace_subdomain)` with the same priority order (tenant apex → admin → everyone else, then
  earliest-created) and returns exactly one candidate per workspace. Previously it loaded every
  member of up to 25 workspaces into JS and sorted them to keep the first row.
- Existing mapping/priority tests updated to emit the ranked rows the SQL now returns.

## Round 14 (same day) — widget dedupe completes

- **Question bank and attendance widgets now dedupe identical configurations too**
  (`questionBankRepositoryWidgets.ts`, `attendanceRepositoryWidgets.ts`): question bank's shared
  conditional-aggregate SELECT is built from unique configurations only, and attendance's bounded
  `runWidgetQueries` loop runs one query per distinct configuration. With the round-12 wiring this
  covers every widget-capable module (contacts, faculty, examinations, hasanat, enrollments,
  sessions, students, finance, question bank, attendance).

## Round 15 (same day) — attendance report predicate materialized

- **Attendance report evaluates the countable-day predicate once**
  (`attendanceReportOverview.ts`): the class/status/monthly/per-student aggregates shared a
  3-subquery predicate that was re-evaluated in four separate scans. A
  `tmp_attendance_countable ON COMMIT DROP` table now materializes the date-ranged countable rows
  (plus a precomputed `attended` flag) once; status, monthly trend and per-student rates read that
  temp table, while the class-rate query keeps its all-time semantics. Predicate passes drop from
  four to two.

## Round 16 (same day) — accounting charts deferred

- **Accounting dashboard charts are lazy** (`AccountingDashboardCharts.tsx` + new
  `AccountingDashboardChartPlots.tsx`): the card shells, legend and the sr-only accessible data
  table stay eager; the Recharts bar/pie plots load behind `React.Suspense` skeletons. The
  AccountingPage closure drops from ~1,934 KB raw to **1,324 KB raw / 413 KB gzip** (≈ −150 KB gzip
  on first open). BiDi legend tests and the dashboard render tests still pass.

## Round 17 (same day) — real-stack Lighthouse baseline

Ran the repo's mobile Lighthouse configuration against the production preview
(`vite preview` + `lighthouserc.cjs`, Chrome mobile emulation, 3 runs):

- **LCP 7.51–7.70 s**, FCP 5.0 s, TBT 20–80 ms, CLS 0, perf score 0.63,
  total transfer 782–783 KiB. The LHCI budget (`LCP ≤ 7,500 ms`) fails by 0.2–2.6 %.
- Largest transfers: i18n English pack 145.6 KiB, Sentry core 97.2 KiB (loads after first paint),
  `vendor-react` 85.1 KiB, `vendor-ui` 80.5 KiB, ts-rest 72.7 KiB, CSS 35.9 KiB,
  `vendor-validation` 29.9 KiB, fonts 28.6 KiB.
- Experiments measured and **reverted** because they made LCP worse or were neutral:
  enabling Vite `modulePreload` (7.58–7.66 s, script budget also failed), removing Google Fonts
  (7.65–7.68 s), splitting `vendor-ui` out of the manual-chunk group (8.21–8.30 s — more chunks),
  deep `@mms/ui` imports for entry-only Button/UiConfigProvider/WORK_SURFACE (no closure change),
  and raising rolldown `codeSplitting.minSize` to 60 KB (no chunk change).
- The measurement points the next work at the 145 KiB English pack and ts-rest/validation entry
  bytes; the budget was **not** raised.

## Round 18 (same day) — English pack split off the entry payload

- **Split `APP_TRANSLATIONS_EN` into a core pack + lazily loaded tenant-module pack**
  (`appTranslationsEnCore.ts` 2,270 keys, `appTranslationsEnModules.ts` 8,202 keys, generated from the
  full dictionary). `appTranslations.ts` now registers only the core pack at boot and exposes
  `hasTranslationKey`; `ensureEnglishModulePack()` in `fe-core` dynamically imports the module pack,
  merges it into English, and is awaited by the tenant authenticated shell and the platform console
  route tree (login/2FA/forgot render from core only).
- Manual chunks keep the two packs separate (`mms-i18n-en` core, `mms-i18n-en-modules` loaded after
  auth), so the dynamic pack can never be pulled into the entry graph.
- Measured entry closures: tenant **439 → 329 KB gzip** (1,502 → 1,034 KB raw), platform
  **404 → 294 KB gzip** (1,412 → 944 KB raw). Core pack is 35 KB gzip; module pack is 109 KB gzip and
  loads only after authentication.
- `pnpm lhci` (mobile, 3 runs) now **passes**: LCP **7.0–7.2 s** (was 7.5–7.7),
  FCP **4.6–4.7 s** (was 5.0), transfer **673 KiB** (was 783), perf score 0.64–0.65.
- Test setups register the full English pack so label assertions stay unchanged; the generated split
  files are exempted from the authored-code line/hex ratchets (dictionary data).

## Round 19 (same day) — module dictionary preloaded on authenticated boot

- **Deep links overlap the tenant-module dictionary with the session check**
  (`apps/tenant-web/src/main.tsx`, `apps/platform-web/src/main.tsx`): for any non-entry path, the
  lazy `ensureEnglishModulePack()` import starts as the entry script evaluates instead of waiting for
  auth to resolve and then fetching it before the authenticated shell. Entry/login paths still skip
  it entirely, so the round-18 329/294 KB gzip entry payloads are unchanged.
- Tried and rejected: splitting `lucide-react` out of `vendor-ui` (328 vs 329 KB gzip, one extra
  chunk — no meaningful gain).

## Round 20 (same day) — dashboard sections shared between bell and page

- **Per-section cache + single-flight in `loadDashboardSummary`**
  (`dashboardSummaryService.ts`, `redisKeys.dashboardSummarySection`): the shell's notification
  bell requests a 3-section subset while the dashboard requests all 10, and the alphabetical chunk
  order meant the overlapping sections were usually recomputed. Each section now has a 30 s cache
  entry under the existing `dashboard:summary:*` invalidation prefix plus an in-process single-flight
  key, so a subset read warms the sections the full read later needs (and concurrent reads join the
  same section promise). Covered by a new test that gates the students section and asserts one
  computation across a subset+full overlap (11 dashboard-summary tests total).

## Round 21 (same day) — module dictionary warmed during sign-in

- **Tenant and platform sign-in forms warm the module dictionary on first interaction**
  (`Login.tsx`, `PlatformAuthForm.tsx`): focusing or pressing anywhere in the form starts
  `ensureEnglishModulePack()` while the user types, so the common login → dashboard transition does
  not wait for a cold 109 KB gzip fetch after auth. Bounced visitors never request it, and the
  entry/login Lighthouse path is unchanged (interaction-driven, not on mount).

## Round 22 (same day) — widget aggregate responses cached

- **30 s Redis cache for `POST /widget-aggregates`** (`crudQueryRoutes.ts`,
  `redisKeys.widgetAggregates`): the route now reuses a successful aggregate response keyed by
  tenant + collection + role + SHA-1 of the widget body, mirroring the existing `/metrics` cache.
  Realtime `broadcastTenantUpdate` clears `mms:<tenant>:<collection>:widgets:*` alongside metrics,
  so mutations still invalidate immediately; the role is in the key because aggregates are
  RBAC-filtered.
- Avoids re-running every widget GROUP BY when a dashboard remounts or two tabs load the same Work
  tab inside the TTL.
- Tried and rejected: splitting `vendor-ui` into primitives/icons/overlays (entry 329 → 283 KB gzip
  but LHCI LCP worsened to 7.53–7.57 s from 7.0–7.2 s; reverted).

## Round 23 (same day) — search indexes activated by deploy

- **Out-of-band search indexes are now applied automatically after migrations**
  (`scripts/deploy-on-server.sh`): the deploy queues the existing
  `0197_search_indexes_concurrent.sql` (contacts/students normalized-name, phone, email, address,
  GR-number trigram indexes) plus the new
  `0284_message_logs_search_indexes_concurrent.sql` (body/subject/contact-id trigram indexes for
  messaging log search) through `createIndexConcurrently.js` in the background. `CONCURRENTLY`
  cannot run inside Drizzle's migration transaction, and these files were previously a manual step
  nobody ran; `IF NOT EXISTS` keeps repeat deploys cheap.
- Messaging log search uses leading-wildcard `ILIKE` on `body`, `subject` and `contact_id`, which no
  btree index can serve, so the new GIN/trgm indexes are what make that search scale.

## Round 24 (same day) — tenant entry UI trimmed

- **Tenant entry/auth no longer pulls the whole `@mms/ui` barrel**
  - Deep exports added for `Button`, `Input`, `cn`, form-style tokens, `UiConfigContext` and
    `Toaster`; auth entry fields, status banner, shell, root error boundary and `AppProviders` now
    import those modules directly (the lazy toaster was importing the barrel too).
  - `CheckboxField` is imported directly, and tenant vendor chunks split into `vendor-ui-core`
    (Slot, icons, class utilities), `vendor-ui-form` (checkbox/label/switch/slider) and `vendor-ui`
    (overlay primitives), so entry/login load only the core/form chunks.
- Measured: tenant entry closure **329 → 283 KB gzip**; Login-page closure **345 → 310 KB gzip**.
  LHCI mobile passes at **LCP 7.4 s**, FCP 4.8–5.0 s, TBT 20–80 ms.
- Platform console keeps the shared barrel imports for now (its auth surface uses many more
  primitives); the tenant improvement is self-contained.

## Round 25 (same day) — platform entry UI trimmed

- **Platform console entry/auth now deep-import the shared UI primitives it actually uses**
  (`PlatformProviders`, auth gates/steps, login/forgot pages) instead of the `@mms/ui` barrel; the
  lazy toaster imports `@mms/ui/toast/Toaster` directly. New deep exports cover `Button`, `Badge`,
  `ErrorState`, `LogoMark`, `OtpInput`, `FormField`, form-style tokens, `UiConfigContext` and `cn`.
- Platform vendor chunks split like the tenant app: `vendor-ui-core` (Slot, icons, class utilities),
  `vendor-ui-form` (form controls) and `vendor-ui` (overlay primitives). The platform **entry closure
  drops from 294 → 246 KB gzip** and from 39 → 31 chunks; overlays load only with console pages that
  use dialogs/dropdowns.
- Platform suite: 317 files / 1,225 tests green; full typecheck green.

## Round 26 (same day) — platform console loads only its module strings

- **Platform-console module dictionary split from the tenant pack**
  (`appTranslationsEnPlatformModules.ts`, generated): the console's authenticated routes now load
  only the prefixes it renders — academicCatalog, backup, contacts, dashboard, messaging,
  onboarding, sessions and users (2,782 of 8,202 module keys, ~33 %) — instead of the full tenant
  dictionary. `ensurePlatformEnglishModulePack()` merges that subset over the core pack; platform
  main/ApexRoutes/ApexBootPrefetch use it, while the tenant app keeps the full pack.
- Authenticated platform transfer drops from **110 → 36 KB gzip** for module strings; platform entry
  closure stays at 246 KB gzip. Platform suite (317 files / 1,225 tests) and typecheck remain green;
  bundle/PWA budgets hold.

## Round 27 (same day) — dashboard loads only dashboard strings

- **Tenant dashboard gets its own dictionary subset** (`appTranslationsEnDashboardModules.ts`,
  generated: `dashboard.*` + `reports.*`, 698 keys ≈ 10 KB gzip). `ensureDashboardEnglishModulePack()`
  merges it over the core pack, so the landing route no longer downloads the full 109 KB tenant module
  pack after auth.
- Tenant `App` is now route-aware (via `useLocation`): `/` and `/dashboard` load the dashboard
  subset, every other module route loads the full pack and merges it. Packs merge
  (`mergeLanguagePack`), so navigating dashboard → module → dashboard never drops keys. Deep-link
  preload and the sign-in warm-up both target the dashboard subset.
- Platform keeps its 36 KB console subset (round 26); the tenant full pack remains for module pages.

## Round 28 (same day) — contacts list count merged into the page query

- **`runListPage` derives `total` from `count(*) over ()`** in the page query instead of a second
  `count(*)` scan (`packages/modules/contacts/.../listPageHelper.ts`). The window is evaluated before
  LIMIT/OFFSET, so it still reports the whole filtered set; when an offset lands past the last row
  (no row to read the window from) it falls back to the separate count. Cursor/streaming read paths
  keep their existing count/skip behaviour.
- Covers the contacts list (and any module using this helper) — one fewer scan per Work-directory
  page. Added a unit test asserting a single select, the window total, `hasMore` and the offset.
- All 151 contacts test files / 514 tests remain green.

## Round 29 (same day) — accounting and students lists join the window count

- **Accounting list helper** (`accounting/.../listPageHelper.ts`) now uses the same
  `count(*) over ()` page projection as contacts, removing its second count scan for journal/account
  lists (cursor/streaming paths unchanged).
- **Students list** (`studentRepositoryListPage.ts`) has its own pager (conditional contacts join),
  now merged the same way: page reads add `__listTotal` to `STUDENT_COLUMNS_LIST`, derive `total`
  from the first row, fall back to a count only when an offset lands past the end, and strip the
  window field before hydration. Cursor/export paths keep their count-free/page-relative behaviour.
- Tests updated: the students pager suite now asserts one select for offset pages and the window
  total; accounting (395) and students (261) suites green.

## Round 30 (same day) — shared DB list helper joins the window count

- **`packages/db/src/listPageHelper.ts` now derives `total` from `count(*) over ()`** in the page
  query for offset pages, with the same empty-page fallback and cursor/skip preservation as the
  contacts/accounting helpers. This helper backs finance invoices/payments, enrollments, hasanat,
  IAM tenant-user lists and workshop events, so those Work directories each drop a count scan.
- Added a focused DB-helper unit test (one select, window total, offset, stripped window field).
  Affected suites green: db 44, billing 72, enrollments 89, hasanat 83, iam 120, workshops 42.

## Round 31 (same day) — messaging log list joins the window count

- **Messaging log search list** (`messagingLogsQueryRepository.ts`) now derives `total` from
  `count(*) over ()` on the page query instead of a second scan of its expensive filter
  (leading-wildcard `ILIKE` on body/subject/contact-id plus a contacts subquery). Offset-past-end
  pages fall back to a count; the window field is stripped before `logRowToRecord`.
- Messaging backend suite green (13 files / 69 tests).

## Round 32 (same day) — faculty directory window count

- **Faculty Work directory** (`facultyRepositoryListQueryPage.ts`) carries `count(*) over ()` on its
  LATERAL primary-appointment page query, so offset pages no longer run a separate `count(*)` over
  the same joins/filters. Cursor reads keep the base-set count; offset-past-end pages fall back to a
  count. The window field is stripped before `facultyRowToRecord`.
- Updated the repository-review test mock to the new page+window shape; faculty suite green
  (81 files / 276 tests total).

## Round 33 (same day) — tasks list window count

- **Tasks list** (`tasksRepository.ts`) carries `count(*) over ()` on the page query; offset pages
  no longer run the separate `count(*)` over the same filters. An offset past the last row falls
  back to a count, the window field is stripped before `mapTaskRow`, and the early-return path keeps
  the total.
- Tasks backend suite green (23 files / 106 tests).

## Round 34 (same day) — attendance list window count

- **Attendance Work list** (`attendanceRepositoryList.ts`) carries `count(*) over ()` on the joined
  page query for offset pages, so it no longer runs a separate base-table count. Because the window
  runs over the same `session_classes`/`sessions` joins, `total` also counts session/faculty-filtered
  rows correctly instead of ignoring those joins. Cursor reads keep the base count; an offset past
  the last row falls back to it.
- Attendance backend suite green (33 files / 246 tests).

## Round 35 (same day) — finance/accounting dictionary subset

- **Finance and accounting routes get a generated dictionary subset**
  (`appTranslationsEnFinanceModules.ts`: accounting, finance, contacts, templateEditor, messaging —
  2,924 keys). `ensureFinanceEnglishModulePack()` merges it over the core pack, and the tenant
  route-aware loader selects it for `/accounting*` and `/finance*`.
- Measured: finance/accounting module strings drop from the full **110 KB gzip** pack to
  **41 KB gzip**; the dashboard subset remains 9 KB. Other module routes still load the full pack.
- Deep-link preload picks the same subset. App/main imports and route detection updated.

## Round 36 (same day) — contacts/attendance/messaging dictionary subsets

- **Three more generated route packs** (`appTranslationsEnContactsModules.ts`,
  `...AttendanceModules.ts`, `...MessagingModules.ts`) are selected by the shared
  `ensureEnglishModulePackForPath()` helper (which also routes dashboard and finance). Tenant
  `App`/`main` now call that one helper instead of branching inline.
- Measured gzip: contacts **15 KB**, attendance **6 KB**, messaging **5 KB** versus the full
  110 KB tenant module pack; dashboard 9 KB; finance 41 KB. Unknown routes still load the full pack
  and every subset merges, so navigation never drops keys.

## Round 37 (same day) — students/faculty/sessions/users dictionary subsets

- **Four more generated route packs** selected by `ensureEnglishModulePackForPath()`:
  students (with contacts/sessions/academicTerms), faculty (with contacts/users), sessions (with
  academicCatalog/enrollments/academicTerms) and users (with contacts).
- Gzip sizes: students **29 KB**, faculty **27 KB**, sessions **14 KB**, users **19 KB** — versus the
  full 110 KB tenant module pack. Each remains a separate lazily loaded chunk and merges over the
  cache.
- Unknown routes (examinations, question bank, obligations, tasks, workshops, hasanat, enrollments,
  reports) still fall back to the full pack.

## Round 38 (same day) — every tenant module route has a dictionary subset

- **Generated packs for the remaining module routes** and wired them into
  `ensureEnglishModulePackForPath()`: examinations **6 KB**, question bank **9 KB**, obligations
  **28 KB**, tasks **1 KB**, workshops **2 KB**, hasanat **9 KB**, enrollments **13 KB** gzip — all
  below the full 110 KB tenant pack.
- Person-picker routes (students/faculty/users/enrollments) also carry the `registryPerson` keys so
  shared pickers never fall back to raw keys; all packs remain lazily loaded and merge over cache.
- With this, only non-module paths (settings shell, fallback) use the full pack.

## Round 39 (same day) — settings/backup dictionary subset

- **Settings shell gets a small backup/settings pack** (`appTranslationsEnBackupModules.ts`, 108 keys,
  **2 KB gzip**), selected for `/settings*` and `/backup*`. The settings feature only renders
  backup/settings/branding/audit/theme strings, so it no longer downloads the full 110 KB tenant
  module pack.
- With dashboard 9 KB, finance 41 KB, contacts 15 KB, attendance 6 KB, messaging 5 KB,
  students 29 KB, faculty 27 KB, sessions 14 KB, users 19 KB, examinations 6 KB, question bank 9 KB,
  obligations 28 KB, tasks 1 KB, workshops 2 KB, hasanat 9 KB, enrollments 13 KB and settings 2 KB,
  the full pack is now only a fallback for unknown paths.

## Round 40 (same day) — missing-key safety net for route subsets

- **Pack-change subscriptions** in `@mms/contracts` (`subscribeLanguagePack`,
  `getLanguagePackRevision`) notify translation providers whenever a lazily loaded route pack merges.
  Tenant and platform providers use `useSyncExternalStore` and include the revision in the `t`
  identity, so consumers re-render once the strings land.
- **Missing-key fallback**: if `t(key)` returns the raw key and the English pack does not contain it,
  the provider requests the full module pack once; the subscription then re-renders with the real
  string. This makes the round-27–39 route subsets safe even if static prefix analysis missed a key,
  at the cost of one full-pack fetch only in that exceptional case.
- Added a contracts subscription test; tenant App/Login and platform App tests green after cache
  refresh.

## Round 41 (same day) — zod removed from the tenant entry graph

- **Split runtime Zod schemas out of entry-reachable contract modules**
  - `activityLogSchema`/`activityLogInsertSchema` moved to `userActivitySchemas.ts`.
  - `platformBrandingUpdateSchema` moved to `platformBrandingSchemas.ts` (the types/defaults module
    no longer imports zod).
  - `userRbacModuleRegistry` imports `SYSTEM_MODULES_BY_ID`/`normalizeEnabledModules` from the
    focused settings modules instead of the settings barrel, and `globalSettingsCore` uses a true
    `import type` for the LLM types (the mixed `import { type … }` emitted a side-effect import that
    pulled zod).
  - Module-access denial handling moved to `fe-core/query/moduleAccessDenial.ts` with pure denial
    codes; `queryClient` imports that instead of the contracts-heavy query module.
- Tenant **entry closure drops from 284 → 223 KB gzip** (−61 KB, −21%): `vendor-validation`
  (30 KB) is no longer on the entry path at all.
- LHCI mobile after the split: LCP 7.3 s, FCP 4.8 s, transfer 658 KiB (from 733), all assertions
  passing.

## Round 42 (same day) — platform entry measurement

- Re-measured the platform entry after the round-41 contract splits: **230 KB gzip / 31 chunks**
  (round 25 was 246 KB). The remaining `vendor-validation` presence comes from the contracts root
  chunk imported by entry providers, not from the split modules.
- Tried isolating branding types and deferring the public-branding response schema; both were
  neutral/negative (233 KB, validation still in the root chunk) and were reverted. Tenant entry
  remains 223 KB gzip.

## Follow-ups not applied in this round

- **Widget aggregates**: every module now runs one grouped statement per widget; identical widget
  filters are not deduped/cached yet, so a dashboard with many identical cards can still repeat the
  same grouped query.
- **Dashboard composite sections still serialize on one connection**; the nested RLS tax is gone,
  but the ten independent aggregates are still awaited sequentially.
- **Search indexes**: contacts normalized-name and `message_logs` body/subject GIN indexes exist
  only in an out-of-band SQL file that CI/deploy never runs.
- **English i18n pack** (595 KB raw / 145 KB gz) remains a single module on the boot path; a
  namespace split needs a synchronous bootstrap subset and an ADR-level contract change.
- **Auth/session**: the ts-rest client is now out of both the platform entry and `ApexRoutes`
  static closures; the remaining console boot cost is the shared `@mms/ui`/React shell itself.
