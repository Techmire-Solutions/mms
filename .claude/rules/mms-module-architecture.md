---
description: Universal module architecture, page tabs (operational + required Reports/Setup), manifests, and soft-delete integration
paths:
  - "apps/tenant-web/src/tenant/features/**"
  - "apps/platform-web/src/platform/features/**"
  - "packages/contracts/src/**/*ModuleManifest.ts"
  - "packages/modules/*/src/**"
---

# MMS Universal Module Architecture

**Workflow skills:** new page → `mms-module-page` · Work/trash → `mms-module-work` · Setup → `mms-module-setup` · jobs → `mms-background-jobs` · Reports → `mms-reports-export` · write forms → `mms-form-architecture` · design intelligence → `ui-ux-pro-max`.

## 0. Surface triad (page vs form vs directory)
- **Work directory:** `DataTable` / `WorkBatchTable` + cards via `mms-module-work` — list/search/bulk only.
- **Read detail:** `DetailDrawerShell` — inspection, archive, quick actions; never embed edit forms.
- **Write:** `FormModal` (+ form primitives) — create/edit/builder only; repeatable rows and catalog selects follow `mms-form-architecture.md` (control decision table, `FormCollectionShell` / `FormListFieldCard` / `FormCardTypeSelect`).

## 1. Monorepo Manifests & Domain Modeling
- **Single Manifest SSOT:** Declare a single manifest in `packages/contracts/src/**/*ModuleManifest.ts` defining `moduleId`, entity types, collection/REST keys, default filters, searchable/filterable fields, `setupSubTabs`, and `softDelete` policies.
- **Zero Hardcoding:** UI controls, column registries, query keys, layout hooks, and export services import directly from manifest constants; hardcoded entity configurations are banned.

## 2. Page Shell & Tab Layout
- **Required anchors:** Every tenant module page includes **Reports** and **Setup**, gated via `useModulePermissions(manifest)` (`canViewReports` / `canViewSetup` / `canEditSetup`). Unauthorized anchors are omitted from the DOM.
- **Operational tabs:** ≥1 primary operational surface (daily records, search, filters, views, drawers, bulk actions). Modules may add more peer operational tabs for day-to-day entities (Faculty: Faculties | Departments | Designations). Ban charts and KPI dashboards on operational tabs.
- **Primary tab label:** Module name via `nav.{moduleId}` (or a dedicated entity tab key such as `faculty.tabs.faculties`) — never the generic `module.work` product label, and never industry `staffSingular` for the tab.
- **Internal id:** Standard single-ops modules keep persisted id `"work"` for URL/prefs compat; multi-ops modules use entity ids and migrate legacy `"work"` on read.
- **Order:** operational tab(s) → Reports → Setup.
- **Shell wiring:** `PageHeader` command centre + `useFilteredModuleTierTabs({ canViewSetup, canViewReports, workLabelKey })` for standard modules; multi-ops pages build peer tabs explicitly (Faculty pattern).
- **IO placement (single owner):** Create / Import / Export live in the `PageHeader` action cluster for every operational module — mounted through a module-owned `*PageHeaderActions` component gated on capability (`canWrite` / `canExport` + handler), and hidden in trash (`viewingDeleted`). A second per-tab IO row is banned: the converged gold-standard modules (Contacts, Students, Faculty) deliberately keep one owner so a page never renders duplicate Add/Import/Export chrome. Never put Create/Add/Import/Export/Refresh in a table header; when a directory renders empty and `canWrite`, surface Create through the empty state instead (`ModuleWorkDirectoryEmpty` `firstRunAction`).
- **One table header — every directory and catalog (gold standard, Sessions is the reference):** the product has exactly one table-header composition. Work directories mount `ModuleWorkToolbar` directly; every catalog table — Setup catalogs, detail-tab catalogs, and platform-console lists — mounts `DataTable`, which composes the same primitive. "Catalog" is not a header variant: there is no setup toolbar, no per-surface slot, and no second toolbar component.
- **Gold controls:** the header renders exactly **Search · Filters · Show Deleted | Table/Cards toggle · Columns**, plus the conditional Clear-filters button and active `FilterChips` row. Visibility is capability-conditional (no trash toggle without soft delete, no Columns without a registry, no Filters without facets). Banned in a header: density toggle, primary/Add action, Import/Export/Refresh, status/quick-filter pill rows, inline date-range bars, card-view sort chips, a second trash toggle, and any module-invented control.
- **Filter placement:** facets, sort, quick filters and date ranges live inside the single Filters popover (`ModuleFilterDropdown`, or `DataTable.filterPanel` for date/select extras). Where an action depends on list-local filtered state (e.g. platform workspace export), render it in the nearest `SectionHeader` row above the toolbar, never in the header.
- **Enforcement:** `WorkTaskToolbar` and `WorkListFiltersScaffold` are retired; the primitive's prop set is locked by `ModuleWorkToolbar` contract tests (prop-key type + rendered order) and `pnpm run check:work-directory` (gold toolbar surface + retired-wrapper scan across apps **and** `packages/modules`).
- **Setup content:** Fields customizer, Preferences, and other `setupSubTabs` only — not day-to-day peer catalogs unless they are truly rare lookups.

## 3. Work Directory & Detail Drawer
- **Filters UI SSOT:** Single Filters dropdown owns Work dimensions (presets, status, sort). Duplicate preset pill bars are banned (`ModuleFiltersMenuTrigger` + `ModuleFilterDropdown` gold standard). `FilterChips` render active removable selections only.
- **Directory View Mode SSOT:** Single `viewMode` (`table` | `cards`) via `useWorkDirectoryViewMode`. Person directories mandate `directoryViews: ['table','cards']` (never `list`). Default cards `< md`, table `md+`. Dual-rendering via CSS display utilities is banned.
- **Pagination & Virtualization:** Cards and table share identical server pagination. Virtualize DOM rows via `@tanstack/react-virtual` when rendered items > 30 (`mms-performance.md`). Command KPIs load via `/metrics` endpoint; never compute via client reduction.
- **Column Layout SSOT:** `useModuleColumnLayout` manages visibility and width. Persist via PUT `/column-preferences` and `localStorage` (`mms_{moduleId}_columns_{userId}`). Local device widths take precedence; debounce server updates. Pass `isColumnVisible` into table/cards; boolean flag bags (`show*`) are banned.
- **Detail Drawer:** `DetailDrawerShell` renders entity fields in tab/field registry order with enabled custom fields. In trash mode: display the `DetailDrawerArchivedBanner` / `EntityArchivedBanner` archive chrome + Restore; hide Edit and communication CTAs. Touch targets enforce `min-h-11 min-w-11`.
- **Selection SSOT:** Selection state is owned by the page controller via shared `useWorkSelection`; list-local selection state is banned. Directory rows, select-all controls, bulk bars, and shortcuts bind to controller selection.
- **Two-Layer Bulk Chrome:** Presentational `ModuleWorkBulkActionBar` dock over the shared `BulkSelectionBar` action layer. Mount floating or inline. Escape key clears selection. Never place bulk actions inline with toolbar filters.
- **Work UX invariants:** List failures render `ErrorState` with retry and the `loadFailedHint` description (never a bare title); empty directories use `EmptyState` with a required `title`; `Cmd/Ctrl+N` opens the create flow when `canWrite`; desktop tables use `WorkBatchTable`; cards use `DirectoryEntityCard` + `useWorkCardAction` (`DirectoryEntityCard` SSOT); `isColumnVisible` gates every column/card field.
- **Row actions (one 3-dot menu):** every table row and card footer exposes exactly one overflow trigger composed on `RowActionsMenu` — `ModuleRowActionsMenu` for the common view/edit/delete/restore adapter, `DataTableRowActions` for generic action arrays. Never inline icon-button rows or labeled button clusters, and never a bespoke ellipsis trigger. The trigger `aria-label` names the record (`common.actionsFor` + name); command items are buttons, destinations are real anchors (`href`, new-tab safe); destructive items are separated and last; action columns keep the default `WORK_TABLE_ACTIONS_WIDTH` (no per-table width overrides). Cards keep the View button plus the menu. Ratchet: `pnpm run check:work-directory` (3-dot action menu).

## 4. Setup & Module Preferences
- **Catalog tables — same header as Work:** every Setup catalog, configuration table, and detail-tab catalog renders through `DataTable`, which composes the gold `ModuleWorkToolbar` header (§2). Catalogs get the same five controls, order, and Filters-popover placement as directories; do not add catalog-local Search/Filters/Add/Export chrome to the header. Create/Import/Export live in the page `headerActions` (or the nearest `SectionHeader` when the action depends on list-local state), never in the catalog header.
- **Dirty-Gated Persistence:** Draft preferences in local editor state; persist only on explicit Save when dirty. Do not mount Save button enabled by default.
- **Access Control:** Gate editing and Save mutations with `canEditSetup`; render read-only fallback when view-only.

## 5. Background Jobs & Processing
- **BullMQ Sandboxed Processing:** Long tasks (CSV import/export, bulk messaging, dedup scans, complex reports) offload to BullMQ worker process (`apps/api/src/worker/index.ts`). Never run in the API request path.
- **Live Progress Tray:** Stream execution status via global `BackgroundJobsTray` (`running | completed | failed`, percentage progress, error counts, download artifacts).
- **Worker Job Contracts:** Jobs require idempotency keys, bounded retries with exponential backoff, execution-time tenant/user verification, and concurrency isolation. Auto-retrying message broadcasts or charging payments is banned.
- **Data Transfer Standard:** Module CSV imports and exports must use unified `@mms/contracts` transfer schemas (`createModuleTransferSchema`, `ModuleImportDialog`, `useModuleCsvImportActions`, `useModuleServerCsvExportActions`). Field Whitelist stripping of system metadata (`id`, `tenantId`, `createdAt`, etc.) and 1:1 bidirectional header symmetry are strictly required.
- **Destructive Maintenance Jobs:** Sweeps, purges, and reconcilers are dry-run by default (`--apply` to mutate), honor `DRY_RUN` when scheduled, load the reference set before deleting, enforce an age floor, expose an env kill switch, and run under the leader lease. Deletion without a prior reference read is banned.

## 6. Security Boundaries & Soft-Delete Standards
- **RLS & RBAC:** Enforce transaction-scoped RLS (`SET LOCAL app.current_tenant`) and `can('module.action')`. Omit unauthorized actions from DOM.
- **Manifest Soft-Delete Contract:** Declare `softDelete` configuration (`workExcludesDeleted`, `reportsIncludeDeleted`, `exportsIncludeDeleted`, `captureDeletionReason`, `retentionDays`).
- **Work Trash UX:** Archived records return 404 on active lookups. Synchronize trash mode via URL param `?view=trash` (`ModuleTrashToggle` in toolbar). Preserve active search and faceted filters. In trash: hide Create/Add, bulk delete, and communication CTAs; display Restore.
- **Optimistic Recovery:** Single-record deletions trigger optimistic cache hide + 5–10s Undo toast calling `POST /:id/restore`. Trap PostgreSQL 23505 unique constraint conflicts upon restore. Emit outbox CDC events (`entity.soft_deleted`, `entity.restored`).

## 7. Gold-standard parity (REST tenant modules and platform pages)
Align modules with **Contacts, Students, and Faculty**. Each area is owned by the cited section — verify the module against it instead of re-deriving the norm here:
- **Bulk PUT:** `mms-api-interface.md` §5.
- **Soft-delete lifecycle:** §6 · `mms-data-layer.md` §6 · `mms-api-interface.md` §7.
- **Mutations & modal close:** `mms-form-architecture.md` §2.
- **Setup tier:** §4.
- **Work UX (directory, drawer, IO row, view mode, selection, virtualization, column layout):** §2, §3, §8.
- **Manifest constants & permissions:** §1, §6.
- **i18n & RBAC:** `mms-settings-i18n.md` §4 · `mms-auth-security.md` §3.

## 8. Work Directory Governance
- **Work Directory Standards:** Enforce controller-owned selection (`useWorkSelection`), the unified `ModuleWorkBulkActionBar` + `BulkSelectionBar` stack, and single resolved `viewMode`. CI enforces zero regressions via `pnpm run check:work-directory`.

## 9. Audience-separated module topology & composition shells
- **Module structure:** each vertical module mirrors the `packages/modules/iam/src/` layout (substitute `<domain>` for `iam`) with audience separation — `shared/` (domain types, enums, pure policy/validation; imported by FE and BE), `backend/{tenant.router,platform.router,<domain>.service}.ts` (routes + service + ports/repository adapters; business logic only), `frontend/{components,tenant,platform}` (shared widgets + tenant views + platform views). There is no module root export; consumers always choose an audience subpath.
- **Tenant domain default:** a new tenant domain feature ships in its module's `frontend/tenant` audience (page, hooks, lib, components) with its API in the same module's `backend` audience. The tenant app keeps only shells (`mms-structure-naming.md` §1); a new `features/` folder there is a defect.
- **Subpath exports:** the module `package.json` must expose `./shared`, `./backend/tenant`, `./backend/platform`, `./frontend/tenant`, `./frontend/platform` (plus `./frontend/components` when shared widgets exist). Frontend audiences ship TypeScript source and backend audiences ship `dist/` with a `types` condition (ADR-022). Wildcards must be extension-complete (`*.tsx` or `*.ts`; an extensionless catch-all cannot resolve); a `.ts`-only file under a `.tsx` wildcard gets an explicit entry — a `.ts` vs `.tsx` mismatch silently breaks every consumer (`@mms/mod-*/…` "Cannot find module").
- **Generic domains:** `question-bank`, `workshops`, and `tasks` are generic modules governed by `mms-module-page` / `mms-module-work` (no dedicated domain skill); treat them as standard single-ops modules unless they grow real domain complexity.
- **Composition shells:** `apps/api` is a thin Fastify shell — it initializes `@mms/db`/`@mms/be-core`, keeps only bootstrap/plugins/infra routes, and mounts each module's tenant router under `/api/tenant/<domain>` (tenant auth + `tenantId`) and platform router under `/api/platform/<domain>` (`PLATFORM_ADMIN` + audit). `apps/tenant-web` and `apps/platform-web` import only `@mms/ui`, `@mms/fe-core`, `@mms/contracts`, and `@mms/mod-*/frontend/{tenant,platform}` (+ `/shared`); `apps/tenant-web` is the transitional combined app until the split lands. Business logic never lives in `apps/*`.
