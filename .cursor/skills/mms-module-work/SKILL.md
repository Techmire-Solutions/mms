---
name: mms-module-work
description: Implements Work tabs (metrics, directories, drawers, bulk actions, trash, filters, cards). Use when command centre/Work directory. Do NOT use for module shells (use mms-module-page), setup (use mms-module-setup), or report charts (use mms-reports-export).
license: Proprietary
metadata:
  owner: mms-platform
  last-verified: 2026-12-05
---

# MMS Module Work Workflow

**Rules (norms SSOT):** `mms-module-architecture.mdc` §2–§3, §6–§7 · `mms-data-layer.mdc` §6 · `mms-ui-ux-design.mdc` §4, §8 · `mms-performance.mdc`. Soft-delete lifecycle detail → `mms-soft-delete`.

## When to use

- Changing Work-tier directories, filters, drawers, bulk bars, or command metrics
- Wiring trash/restore UX on a module Work tab
- Aligning table/card chrome to `DataTable` / `WorkBatchTable` / column layout hooks

## 1. Work Architecture & Command Center

- **Scope Boundary**: Work tier contains directories, CRUD, drawers, filters, and bulk actions. Zero analytical charts (belong in Reports).
- **PageHeader & Metrics**: Keep `PageHeader` visible; render command metrics using `ModuleCommandMetricsGrid`.
- **IO placement (single owner)**: Create/Import/Export live in the `PageHeader` action cluster via a module-owned `*PageHeaderActions` gated on capability and hidden in trash. A second per-tab IO row is retired — never re-add one. Never put Add/Create in a table header (`ModuleWorkToolbar` exposes no IO slot); an empty directory surfaces Create through its empty-state `emptyAction` instead.
- **Gold table header (one for every directory and catalog)**: the Sessions header is the reference — exactly **Search · Filters · Show Deleted | Table/Cards toggle · Columns** via `ModuleWorkToolbar` (Work directories) or `DataTable` (every catalog: Setup, detail-tab, platform — it composes the same primitive). Never `WorkTaskToolbar`/`WorkListFiltersScaffold`; both retired. No per-surface header variant exists. No Add/Import/Export/Refresh, density toggle, status/quick-filter pill rows, inline date-range bar, card sort chip, or second trash toggle in the header. IO belongs to the page header; filters (facets, sort, presets, date range) live inside the single Filters popover (`DataTable.filterPanel` for date/select extras); list-local-state IO goes in a `SectionHeader` row above the toolbar. Ratchet: `pnpm run check:work-directory` (gold toolbar surface).
- **Row actions (one 3-dot menu)**: every table row and card footer uses the shared `RowActionsMenu` — `ModuleRowActionsMenu` for common CRUD, `DataTableRowActions` for generic arrays — never inline action-button rows or bespoke ellipsis triggers. Trigger label names the record (`common.actionsFor`); destructive items last/separated; default action-column width (no overrides); cards keep View + menu. Ratchet: `pnpm run check:work-directory` (3-dot action menu).
- **Filters SSOT**: Single filter menu via `ModuleFilterDropdown` / `ModuleFiltersMenuButton`. Active state indicated by count badge + Clear CTA; never duplicate active filters in a permanent pill bar.
- **Selection SSOT**: Page controller owns row selection via `useWorkSelection`; list-local selection state is banned.
- **Virtualization**: Mandatory `@tanstack/react-virtual` row virtualization whenever collection items > 30.
- **Data Transfer & Import/Export**: Form module CSV import dialogs wrap `ModuleImportDialog` via `useModuleCsvImportActions` consuming the module's SSOT `ModuleTransferSchema` from `@mms/contracts`. Exports enforce Field Whitelist metadata stripping and 1:1 bidirectional header symmetry.

## 2. Implementation map

| Concern | Path / symbol |
|---------|----------------|
| Tables | `packages/fe-core/src/components/data-table/DataTable.tsx`, `packages/fe-core/src/components/WorkBatchTable.tsx` |
| Column layout | `useModuleColumnLayout` |
| Cards | `DirectoryEntityCard`, `DirectoryCardFooterActions`, `DirectoryCardMetaGrid` |
| Card actions | `useWorkCardAction` |
| Toolbar / trash | `ModuleWorkToolbar` (gold header), `ModuleTrashToggle` |
| Data Transfer / Import | `ModuleImportDialog`, `useModuleCsvImportActions`, `ModuleTransferSchema` (`@mms/contracts`) |
| Data Transfer / Export | `useModuleServerCsvExportActions`, `buildExportGrid`, `runGridCsvExportJob` |
| Bulk | `ModuleWorkBulkActionBar`, `BulkSelectionBar`, `BulkSelectionDeleteAction`, `BulkSelectionRestoreAction` |
| Row/card actions | `RowActionsMenu` (engine), `ModuleRowActionsMenu` (CRUD adapter), `DataTableRowActions` (generic array adapter), `ROW_ACTIONS_TRIGGER_CLASS` / `ROW_ACTIONS_CARD_TRIGGER_CLASS` |
| Archive chrome | `@mms/fe-core/components/DetailDrawerArchiveChrome` (`EntityArchivedBanner`, `DetailDrawerArchivedBanner`) |

## 3. Soft-Delete Trash & Bulk Operations

- Bind trash mode to `?view=trash`; preserve filters/search when toggling `ModuleTrashToggle` in `ModuleWorkToolbar`.
- Hide Create/Add and Export in trash mode; guard `Cmd/Ctrl+N`.
- Archived drawers: archive banner + Restore; hide Edit/communication CTAs (full lifecycle → `mms-soft-delete`).
- Two-layer bulk chrome: `ModuleWorkBulkActionBar` (dock) over `BulkSelectionBar` (actions). Never fork adapters or duplicate selection hooks.
- Bulk actions never add/remove system-managed values (role tags, computed fields). Filter them from selection UI and rely on the server's `400` for reserved names.

For the full list of 8 invariant ratchets enforced by CI, see [references/work-directory-ratchets.md](references/work-directory-ratchets.md).

## 4. Verification

```bash
pnpm --filter mms-tenant-web typecheck && pnpm --filter mms-tenant-web lint
# When directory chrome / WorkBatchTable consumers change:
pnpm run check:work-directory
```

## Related skills

`mms-module-page`, `mms-soft-delete`, `mms-query-factories`, `ui-ux-pro-max`.
