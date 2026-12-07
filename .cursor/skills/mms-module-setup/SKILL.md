---
name: mms-module-setup
description: Implements module Setup tier (Preferences, sub-tabs, setup audit, cascading). Use when module settings/setup. Do NOT use for field registry (use mms-fields-registry), /settings (use mms-settings-i18n), or work tier (use mms-module-work).
license: Proprietary
metadata:
  owner: mms-platform
  last-verified: 2026-12-05
---

# MMS Module Setup Workflow

**Rules (norms SSOT):** `mms-module-architecture.mdc` §4 · `mms-fields.mdc` · `mms-settings-i18n.mdc`. Field definitions → `mms-fields-registry`.

## When to use

- Adding or changing module Setup sub-tabs / Preferences panels
- Wiring dirty-gated setup save + setup audit
- Cascading field visibility from registry into forms/drawers/directories (with `mms-fields-registry`)

## 1. Setup Tier Architecture & Sub-Tabs

- **Tier Structure**: Module Setup (`tierId: 'setup'`) houses Preferences and manifest-declared `setupSubTabs` (e.g. `['preferences', 'fields']`).
- **Shell Standard**: Render via `SubTabBar` + `useModuleSetupSubTabs` (`packages/fe-core/src/hooks/useModuleSetupSubTabs.ts`).
- **RBAC Gating**: Gate edit with `canEditSetup`; render `SetupReadOnlyMessage` for view-only.
- **Isolation**: Module preferences stay in the module Setup tab — never under global `/settings`.
- **Catalog tables — same header as Work**: every Setup catalog / configuration table renders through `DataTable` and therefore the gold table header (`mms-module-architecture.mdc` §2): Search · Filters · Show Deleted | View toggle · Columns only. No catalog-local Search/Filters/Add/Export chrome in the header; IO belongs to the page `headerActions` (or the nearest `SectionHeader` when it depends on list-local state). Verify with `pnpm run check:work-directory` (gold toolbar surface).

## 2. Implementation map

| Concern | Path / symbol |
|---------|----------------|
| Sub-tabs | `useModuleSetupSubTabs`, `SubTabBar` |
| Drafts | `useSettingsDraft` |
| Backend routes | `apps/api/src/lib/registerModuleSetupConfigRoutes.ts` |
| Module panels | `*SetupSaveActions` / `*SetupPanelState` under `apps/tenant-web/src/tenant/features/*/` |

## 3. Preferences & Drafting

- Draft in memory (`useSettingsDraft`); ban auto-save on every keystroke.
- Save CTA is dirty-gated; await typed REST (`saveSettingsAsync`) before success UI.
- Mutating config logs setup audit (`POST /api/{module}/setup-audit`).

## 4. Field Visibility Cascade

Prefer deactivating fields over erasure. Before delete, run `get*FieldRemovalIssues()` from `@mms/contracts`. Disabling a field must remove it from forms, drawers, directory columns/cards, filters, and CustomReportBuilder/export columns.

## Verification

```bash
pnpm typecheck
pnpm --filter mms-tenant-web lint
# Spot-check Setup save + reload for the module you touched
```

## Related skills

`mms-fields-registry`, `mms-module-page`, `mms-settings-i18n`, `mms-form-architecture`.
