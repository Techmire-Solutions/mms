---
description: DRY guidelines, duplication thresholds, extraction patterns, and @mms/contracts export standards
paths:
  - "packages/contracts/**"
  - "packages/ui/**"
  - "apps/tenant-web/src/lib/config/**"
  - "apps/tenant-web/src/hooks/**"
  - "apps/tenant-web/src/tenant/hooks/**"
  - "apps/api/src/lib/**"
---

# MMS DRY & Shared Package Policy

**Workflow skills:** `mms-shared-package` (extract/export pure helpers and Zod DTOs) · `mms-shared-ui` (shared UI components & cross-console governance).

## 1. Proactive Search & Duplication Audits
- **Shared Component Architecture SSOT (`@mms/ui`):** All reusable UI primitives live in `@mms/ui` (`packages/ui`). Zero duplicate components across Tenant and Platform consoles; see `mms-shared-ui.md` for the authoritative topology, facade rules, and console boundaries.
- **Search First:** Audit `@mms/contracts`, `packages/ui/` (`@mms/ui`), `apps/tenant-web/src/lib/config/`, `apps/tenant-web/src/hooks/`, `@/components/app/`, and `@/components/common/` before creating components, layouts, forms, dialogs, utilities, or DTOs. Extend existing abstractions via optional props rather than duplicating.
- **Consumer Compatibility:** Shared component changes must maintain backward compatibility for existing consumers. Verify consumers, run tests, and check affected pages.
- **Right-Sized Abstractions:** Consolidate identical duplication without changing behavior; do not force unrelated functionality into monolithic abstractions. Compose small primitives when call sites differ.
- **Shared Chrome SSOT:** Enforce central primitives and design tokens:
  - Overlays: `OverlayShell`, `Modal` (`open` / `onClose` / `title` / `footer` props), `Drawer` + `DrawerHeader` / `DrawerFooter`; entity drawers use `DetailDrawerShell`.
  - Selection Docks: `BulkActionDock` (`BulkActionDock.Action`, `BulkActionDock.Separator`, `BulkActionDock.Delete`, `BulkActionDock.Restore`).
  - Selects & Dropdowns: `DropdownSelectBase` & `useDropdownListbox`.
  - Directory Cards & Grids: `DirectoryEntityCard`, `EntityCard`, `DirectoryCardMetaGrid`.
  - Entity Messaging: `EntityMessagingActions`.
  - Data Tables & Headers: every directory **and** catalog table uses exactly one header composition — `DataTable` (`@mms/fe-core/components/data-table`) for catalogs, `ModuleWorkToolbar` for server-paginated Work directories, both resolving to the same five-control gold header (`mms-module-architecture.md` §2). One toolbar component, no per-surface header variants, no catalog-local header chrome. Hand-rolled `<Table>` is restricted to the reviewed allowlist in `scripts/check-work-directory.mjs`.
  - Row & Card Actions: one shared `RowActionsMenu` engine (`ModuleRowActionsMenu` and `DataTableRowActions` adapters). Inline action-button rows, per-module overflow triggers, and custom action-column widths are banned (`mms-module-architecture.md` §3).
  - Ban duplicating UI markup or overlay chrome across features.
- **Document Template SSOT:** One editor (`DocumentTemplateEditor`), one renderer (`TemplateElementContent`/`TemplateDocumentPreview`) and one print helper (`printTemplateDocument`) serve every printable module document. Adapters supply localized fields/presets, sample payload and layout only; per-module receipt/report-card markup or persistence forks are banned (`mms-document-templates.md`).
- **Entity Descriptors:** Consume `EntityDescriptor<T>` registries (`@/components/common/entityRegistry`, `mms-ui-ux-design.md` §6). Runtime labels mandate `labelKey: AppTranslationKey`.
- **Node 24 Built-Ins:** Prefer native built-ins over external dependencies (`mms-dependencies.md` §3).
- **Zod DTO SSOT:** Share DTO contracts in `@mms/contracts`. Derive variants via `.pick()`, `.omit()`, or `.extend()`.

## 2. Extraction Thresholds & Strategy
- **Trigger Conditions:** Promote logic to shared layers when:
  1. Identical logic appears >= 2 times in separate files.
  2. Logic crosses feature or frontend <-> backend boundaries.
  3. Logic exceeds 15 lines of duplicate implementation.
  4. Dimension, toast width, or z-index appears >= 3 times (promote to `index.css` `@theme`).
- **File Sizing Decomp:** When single files exceed the 300-line cap (`mms-structure-naming.md` §3), decompose by concern within the feature folder without modifying barrel exports.

## 3. Monorepo Layer Boundaries
- **`@mms/contracts`:** Pure validation schemas, types, constants, default configs, and formatters. Named exports only; no `@mms/contracts/src/**` deep imports — only the root entry point and the subpaths declared in `packages/contracts/package.json` `exports` (`mms-structure-naming.md` §1). Zero React, DOM, Fastify, or DB dependencies.
- **`apps/tenant-web` / `apps/platform-web`:** shells only — providers, routing, app-level composites (`components/app`), cross-feature facades (`@/tenant/hooks/collections/*`). Reusable primitives come from `@mms/ui`; domain feature logic lives in `@mms/mod-*/frontend/{tenant,platform}` (`mms-structure-naming.md` §1). Ban direct cross-feature imports (`featureA` from `featureB`).
- **`apps/api`:** Fastify kernel and composition only — `app.ts`, `bootstrap`, `config`, `plugins`, `middleware`, app-level `routes/`, `modules/<slice>/adapters.ts`, `worker`, `scripts`. Domain routes, use-cases, services, repositories, and Drizzle schemas live in `@mms/mod-*` and `@mms/db` (`mms-module-architecture.md` §9, ADR-019).

## 4. Quality Bar & Code Cleanup
- **Strict Typing:** Strict TypeScript required. Use `unknown` + narrowing. Explicit `any` is banned (`@typescript-eslint/no-explicit-any`).
- **Documentation & Tests:** JSDoc required on public exports in `packages/contracts` only. Pure helpers in `@mms/contracts` require unit tests.
- **Dead Code Elimination & Pre-Deletion Checks:** Prune unused imports, dead variables, and legacy shims within change boundary. When deleting or migrating UI components or legacy files, execute the mandatory pre- and post-deletion gates in `mms-shared-ui.md` §4 (`typecheck`, `lint`, `build`, and `check:shared-ui`).
- **Formatting SSOT:** Format all dates and currency via `formatDate` and `formatMoney` from `@mms/contracts` (`mms-settings-i18n.md`).
- **Banned Anti-Patterns:** Per-module bulk-bar forks; per-list selection hooks (use `useWorkSelection`); parallel primitive component implementations in Tenant or Platform consoles.

