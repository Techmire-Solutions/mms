---
description: Consolidated UI component primitives, design tokens, navigation tabs, notifications, accessibility (RTL / WCAG), and mobile-first responsiveness (§4)
paths:
  - "apps/tenant-web/src/components/**/*.tsx"
  - "apps/tenant-web/src/tenant/features/**/*.tsx"
  - "apps/platform-web/src/platform/**/*.tsx"
  - "apps/tenant-web/src/tenant/pages/**/*.tsx"
  - "apps/tenant-web/src/tenant/components/**/*.tsx"
  - "apps/tenant-web/src/index.css"
  - "apps/tenant-web/src/tenant/hooks/useBranding.ts"
  - "apps/platform-web/src/lib/notify.ts"
---

# MMS UI, UX & Design System

**Workflow skills:** design intelligence → `ui-ux-pro-max` · modern web guidance → `modern-web-guidance` CLI (`pnpx modern-web-guidance@latest search "<query>"`) · shared UI governance → `mms-shared-ui` · primitives/shells → `mms-frontend` · axe/§4 verify → `mms-a11y-smoke` · FormModal norms → `mms-form-architecture`.

## 1. Central Primitives Enforcement
- **Modern Web Standards:** All UI primitives, dialogs, drawers, popovers, and layout elements adhere to `modern-web-guidance` (`pnpx modern-web-guidance@latest search "<query>"`). Implement top layer popovers (`declarative-dialog-popover-control`), backdrop light-dismiss (`light-dismiss-a-dialog`), body scroll locking (`prevent-page-scroll-under-modal-dialog`), entry/exit transitions (`@starting-style`), and motion scaling (`respect-os-text-scale`, `prefers-reduced-motion`).
- **Shared UI SSOT (`@mms/ui`):** All foundational design-system primitives (`Button`, `Badge`, `Input`, `Select`, `Switch`, `Checkbox`, `Textarea`, `Slider`, `Label`, `Card`, `Table`, `Modal`, `DropdownMenu`, `Popover`, `Tooltip`, `Skeleton`, `Avatar`) live in `@mms/ui` (`packages/ui`). Platform Console imports directly from `@mms/ui`; Tenant Console also imports directly from `@mms/ui` (the app-local `components/ui/` facades were retired in the monorepo migration). Hand-rolled or duplicate UI component implementations are strictly banned.
- **Banned Raw Controls:** Never emit raw `<button>`, `<input>`, `<select>`, `<textarea>`, `<table>`, `<dialog>`, or native checkboxes/switches where design system primitives exist. The sanctioned `Table` primitive renders the real `<table>` required by §5; the ban targets hand-rolled markup, not the semantic element.
- **Sanctioned Primitives (`@mms/ui` primitives, `@mms/fe-core` composites/engines, `@/components/app/*` composites, `@/components/common/*` engines):**
  - **Inputs & Controls:** `Button` (min 44×44px), `Input`, `LeadingIconInput`, `FormSelect`, `EditableSelect`, `Textarea`, `Checkbox`, `Switch`.
  - **Overlays & Drawers:** `FormModal` (portal shell), `DetailDrawerShell` (entity drawer with `DetailDrawerArchivedBanner` / `EntityArchivedBanner` archive chrome), `Popover`, `Tooltip`, `DropdownMenu`.
  - **Layout & Shells:** `AppShell` (universal frame), `ModulePageShell` / `ModuleScaffold` (page shell), `Table` (semantic table); `DataTable` / `WorkBatchTable` virtualize when rendered rows > 30.
  - **Directory & Cards:** `DirectoryEntityCard` (descriptor work-card composite), `EntityCard`, `ModuleDirectoryCards` (grid), `DirectoryCardFooterActions`, `DirectoryCardMetadata`, `StatCard`, `ModuleCommandMetricsGrid`, `BulkActionDock`, `ModuleTrashToggle` (`aria-pressed={showDeleted}`).
  - **Form collection chrome:** `FormCollectionShell`, `FormListFieldCard`, `FormAddAnotherButton`, `FormCardTypeSelect`, `FormSelectWithQuickCreate` — norms and control decision table live in `mms-form-architecture.md` (ban inventing parallel form card systems here).
  - **Feedback & States:** `EmptyState`, `ErrorState`, `FieldErrorMessage`, `PageHelpCallout`, `StatusBadge` (pair with `t()`, never color alone), `notify.{success,error,warning}` from `@mms/fe-core` (`packages/fe-core/src/notify.ts`).

## 2. Design Tokens & Surface Styling
- **Semantic Tokens Only:** Use the `@mms/tailwind-config/theme.css` theme map (`hsl(var(--primary))`; no `oklch()` outside that map). Zero raw hex colors or arbitrary Tailwind brackets (`bg-gray-100`, `rounded-[2rem]`). Print styles quarantined in `packages/fe-core/src/print/printTemplateStyles.ts`.
- **Token-Exemption Register:** Exclusively allowed in `ThemeModeSelector.tsx`, `printTemplateStyles.ts`, `printBrandingTokens.ts`, `documentFavicon.ts`, `qrCodeGenerator.ts`, `extractLogoBrandColors.ts`, `ErdMermaidDiagram.tsx`, `themeScope.ts`, `Brand*.tsx`, `template-editor/`, and the branding contrast utilities under `packages/contracts/src/branding/brandingColor*.ts`.
- **Micro-Typography & Sizing:** `text-4xs` / `text-3xs` / `text-2xs` all resolve to the 12px legibility floor (`tooling/tailwind-config/theme.css`); build hierarchy from weight, tracking and colour rather than shrinking below it. Semantic z-index: `z-modal` (50), `z-modal-priority` (60), `z-popover` (70), `z-toast` (100). Never write arbitrary font-size or z-index bracket classes (`z-[100]`).
- **Touch Target Floor:** Mandatory `min-h-11 min-w-11` (44×44px) on all interactive triggers, buttons, inputs, and action icons. Never use `min-h-[44px]`.
- **Surfaces & Insets:** Use `WORK_SURFACE` / `WORK_SURFACE_INNER` for panels, `FORM_CARD` for forms (`formStyles.ts`). Use `color-mix(in srgb, hsl(var(--primary)) 20%, transparent)` for tints. Outer card primitives govern padding (`p-4` / `px-5 py-4`); no child-level inline offsets (`ms-1`). Honor `useReducedMotion()`.

## 3. Accessibility (WCAG 2.2 AA) & RTL Standards
- **Focus & Keyboard:** `focus-visible:ring-2 focus-visible:ring-ring`, focus-return on modal/drawer dismiss, `scroll-margin-top` / `scroll-padding` to prevent sticky headers from obscuring focused controls.
- **Inputs & Forms:** `useId()` for `id`/`htmlFor`, `aria-label` on icon buttons, never block paste on inputs (`onPaste` prevention banned). Provide single-pointer buttons for draggable interactions.
- **BiDi Logical Properties Only:** Physical direction classes are strictly banned. Use logical equivalents: `ms-*`/`me-*`, `ps-*`/`pe-*`, `start-*`/`end-*`, `text-start`/`text-end`, `border-s-*`/`border-e-*`, `rounded-s-*`/`rounded-e-*`, and `rtl:rotate-180` for directional icons.
- **Typography:** `text-wrap: balance` on headings, `text-wrap: pretty` on copy. Urdu (`lang="ur"`) requires `line-height: 2.2` and `dir="auto"`.
- **System-Managed Values:** Render server-owned chips with a lock icon, the visible value in the accessible label (value + “managed automatically”), and a non-color cue for archived state. No remove control; do not put them in editable multi-selects. Permission-hidden fields must hide the chip and its metadata.

## 4. Mobile-First Responsiveness & Breakpoints
- **Layout Bounds:** Zero horizontal overflow (`max-w-full`, `100vw` limit). No fixed pixel widths (`w-[1200px]`); use relative units. Wrap wide tables in `overflow-x-auto max-w-full`.
- **Mobile Viewports:** Prefer `dvh`/`svh` + `safe-area-inset-*` over raw `vh` for modals and sheets. Unknown tenant subdomains hard-redirect to `/tenant-not-found?subdomain=…`.
- **Breakpoints:** Mobile (<640px base: 1-col forms, card directories), Tablet (640–1024px `sm:`/`md:`: 2-col forms, directory table mode), Desktop (1024px+ `lg:`/`xl:`: AppLayout sidebar, horizontal tier tabs).
- **Container Queries & Zero CLS:** Use `@container` (`@md:`, `@sm:`) for component-width layouts. Explicit `aspect-ratio` or reserved dimensions on media and charts (CLS = 0).

## 5. Data Tables, Live Regions & Contrast Modes
- **Table Semantics:** Real `<table>` elements with `<th scope="col|row">` and `<caption>`. Styling `<div>` grids into tables is banned. Sort headers set `aria-sort="ascending|descending|none"`.
- **Table Header (one composition):** every directory and catalog uses the same shared table header — `ModuleWorkToolbar` via `DataTable` (Search · Filters · Show Deleted | View · Columns). The control contract, banned controls and IO placement are owned by `mms-module-architecture.md` §2; do not restate or vary them per surface.
- **Row Actions (one menu):** every row/card exposes a single 3-dot overflow trigger from the shared row-actions menu (`mms-module-architecture.md` §3). The trigger names the record; command items are buttons, destinations are anchors; destructive items are last and separated; the menu flips at viewport edges and returns focus to its trigger.
- **Virtualization:** All directories and tables rendering > 30 items must use virtual scrolling via `@tanstack/react-virtual` (`mms-performance.md`).
- **Live Regions:** Background progress, save confirmations, and filter result counts expose `aria-live="polite"` (`role="status"`); busy containers set `aria-busy="true"`.
- **Contrast & Reading Order:** Support `prefers-contrast` and `forced-colors`. DOM order must match RTL visual reading order; positive `tabindex` is banned.

## 6. Single Source of Truth (SSOT) Entity UI Registry
- **Declarative Descriptor:** Primary entities define descriptors via `createEntityDescriptor<T>()` (`@/components/common/entityRegistry`, types at `@mms/fe-core/components/entityRegistryTypes`).
- **Automatic Derivations:** Single schema drives `getTableColumns()`, `getCardFields()`, `formatFieldValue()`, and `getDrawerSections()`.
- **Zero Forking:** Directory views, cards, filter chips, and detail drawers must consume descriptors; never duplicate ad-hoc column lists or attribute layouts.

## 7. i18n-Resolved Descriptor Hook Pattern
- **Colocation & Resolution:** Every module provides a localized `use{Entity}EntityDescriptor()` hook invoking `useStaticEntityDescriptor` with an application translation key resolver.
- **Consumer Wiring:** Directory views (`ModuleScaffold`, `ModuleWorkDirectoryEmpty`, `ModuleWorkTableHeader`, `DirectoryCardMetadata`, `DetailDrawerShell`) consume resolved hook results, never raw descriptor constants or inline translation maps.

## 8. UI/UX Pro Max Design Intelligence System
- **Mandatory Usage When Coding UI/UX:**
  - Consult UI/UX Pro Max (`python3 .agent/skills/ui-ux-pro-max/scripts/search.py "<keywords>" --design-system -p "MMS"`, skill `ui-ux-pro-max`). Use dials: `--density 7-9` for compact administrative directories, `--motion 2-4` for enterprise transitions.
  - Search targeted domains: `--domain style`, `--domain ux`, `--domain typography`, `--domain chart`, `--domain color`, `--stack react`.
- **Mandatory Checks When Reviewing UI/UX** (each check is owned by the cited section — verify there, do not restate):
  - Semantic tokens & raw colours → §2 · BiDi logical CSS → §3 · touch-target floor → §2.
  - Text resilience, heading balance and reflow at 375 / 768 / 1024 / 1440px → §3, §4.
  - Status/badge pairing (`t()` + colour) and micro-interaction timing → §2, §5.
  - Keyboard, focus rings, focus return, no blocked paste → §3.
  - Modern Web Standards compliance and guide disclosure → §1.

## 9. Verification Standards
- **Verification Gates:** Verify interactive controls with axe smoke (`e2e/tests/a11y/a11y-shell.spec.ts`, skill `mms-a11y-smoke`) for zero serious/critical violations. Spot-check 375 / 768 / 1024px viewports and RTL (`dir="rtl"`).
- **Layout Shift & Visual Baselines:** Zero-CLS is measured in production by the dependency-free sampler in `packages/fe-core/src/reporting/webVitals.ts` (5% of page views, reported by route + language); entry shells keep opt-in Playwright baselines (`e2e/tests/visual-shell.spec.ts`, `e2e/tests/platform/visual-shell.spec.ts`, `VISUAL=1`).
- **Vocabulary Gate:** the components named in §1 are machine-checked to still exist — `node scripts/verify-rules-integrity.mjs` fails if a sanctioned primitive is renamed without updating this rule.
