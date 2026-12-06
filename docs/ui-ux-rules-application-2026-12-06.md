# UI/UX Rules Application — 2026-12-06

**Status:** in progress (goal round 1) — the whole frontend was re-audited against
`mms-ui-ux-design` §1–§9, the confirmed rule violations were fixed, and the rendered
breadth corpus is clean (0 page overflow, 0 serious/critical axe). Remaining items are
recorded in §6.

## 1. Scope

Tenant console, platform console, `packages/modules/*/src/frontend`, `@mms/fe-core`,
and `@mms/ui` — 5,403 source files. The static sweep covers the whole tree; the
rendered sweep covers the 20 tenant Work routes plus 9 platform routes at 1440/375
(light/dark) through `e2e/scripts/capture-ui-ux-review.mjs`.

## 2. Method

1. Run every existing UI/UX gate (BiDi, shared-UI, code-norms, i18n, forms,
   work-directory) plus `pnpm typecheck` / `pnpm lint`.
2. Static edge-cases the gates do not cover: raw Tailwind palettes, arbitrary
   brackets, raw `<button>/<input>/<select>/<textarea>`, positive `tabindex`,
   blocked paste, hardcoded `aria-label`/`placeholder`/`title`, emoji-as-icon,
   missing `alt`/dimensions, fixed pixel widths, `vh`/`screen` units.
3. Capture the breadth corpus and axe-scan it; inspect measured overflow,
   truncations, small targets, and CLS.
4. Verify each fix in the browser (computed styles, hit areas, SVGs) and with
   focused tests before closing it.

## 3. Fixed in this round

| # | Area | Defect | Fix |
|---|---|---|---|
| 1 | Hasanat denominations | Stored/rendered emoji glyphs (`⭐ 🌟 ✨ 💎 👑 🏆 🎖️ 📿`) were used as UI icons in the editor, cards, stock, dashboard, table and distribution chips. | New `DenominationIcon` maps legacy emoji to semantic names (`Star`, `Sparkles`, `Gem`, `Crown`, `Trophy`, `Medal`, `Heart`, `Gift`) and renders Lucide SVGs; the editor stores semantic names; all eight render sites use the component. Localized `hasanat.denominations.icons.*` labels added in en/ar/ur/fa. |
| 2 | Denomination editor | After the icon swap the unselected picker icons inherited near-white `primary-foreground` on `bg-muted` (invisible) and the custom-colour input stretched full width. | Explicit `text-primary` (selected) / `text-muted-foreground` (unselected) and a 44×44 `shrink-0` colour input. Verified in the browser: 14 Lucide SVGs, no emoji text, 0 axe violations. |
| 3 | Tokens | `bg-[--color-surface-table-footer]` used an arbitrary bracket in two table footers; `ring-black/[0.04]` slipped past the arbitrary-colour ratchet. | `bg-surface-table-footer` (theme utility) and `ring-foreground/5`. |
| 4 | i18n / shared UI | Platform WhatsApp form had a hardcoded English placeholder; `Field.aiHint` hardcoded the `"AI suggestion"` accessible name. | Reused the existing `whatsapp.phoneNumberIdPlaceholder` key; `aiHintLabel` is now required whenever `aiHint` is supplied (no hardcoded fallback). |
| 5 | Badges | `Badge` could shrink in a flex row and clip its own label (`Active` rendered 41 px against 51 px of text in the platform workspace cards). | Base badge is `shrink-0 whitespace-nowrap`; pinned by a `Badge` test. |
| 6 | Card/section headers | `CardTitleBar`, `SectionHeader` and `ReportChartCard` truncated explanatory subtitles (e.g. the profile contact note clipped at 375 px; platform settings/report copy clipped). | Subtitles now wrap (`text-pretty`, no `truncate`); headings stay single-line. Verified at 375 px: `scrollWidth === clientWidth` on profile, platform settings and both report subtitles. |
| 7 | Platform Reports | Operator email was truncated with no fallback on mobile. | `break-all` plus the full value in `title` (same pattern as the UX-40 account summary fix). |
| 8 | Users → Setup roles | The role-select `Button` inherited `whitespace-nowrap`, so the role description was clipped mid-sentence (331 px visible vs 400 px of text) and could not be read. | `whitespace-normal` on the multi-line select button; pinned by a `RolesListSidebar` test. Rendered check: 331 px client = 331 px scroll, 55 px tall. |

## 3b. Round 2 — breakpoints, RTL and remaining truncation

Captured the five core modules at **1440 / 1024 / 768 / 375** (light + dark) and the
core surfaces in **ar / ur / fa**, then triaged the measured overflow/truncation list.
Fixes:

| Area | Defect | Fix |
|---|---|---|
| Analytics pinned widgets | The widget type/collection metadata (`Progress Ring • Financial Invoices`) was `truncate` with no fallback and clipped at 375 px in en/ur/fa. | Wraps (`text-pretty`) and exposes the full label via `title`; the widget title also got a tooltip. Verified: `clientWidth === scrollWidth` at 375 px. |
| Dashboard → Active Sessions | Session names truncated in the list with no way to read the full value at 1024/375. | Full name in `title`. |
| Tasks directory | The link's title cell had no full-value fallback (the row-header button already had one). | Explicit `title` and an inner `truncate` span; pinned by a column test. |
| Settings → Display mode | Farsi labels clipped because the radio cards inherited the Button `whitespace-nowrap` (system: 63 px vs 98 px). | `whitespace-normal` on both tenant and platform selectors; pinned by a test. |
| Settings → Corner style | Farsi preset labels (`تیز (بدون گردی)`) clipped inside the nowrap preset buttons. | Presets wrap (`whitespace-normal`, `h-auto`, `leading-tight`); pinned by the existing corner-selector spec. |

The remaining measured “truncations” in the corpus were verified as false positives:
decorative absolute-positioned glow layers extend an element’s `scrollWidth`, `sr-only`
labels are 1 px by design, and checkbox/sort-header targets carry a 44 px `::after`
overlay.

## 3c. Round 3 — platform tablet audit and compact-card density

Swept **every platform route at 768 and 1024** (axe WCAG 2.2 AA + overflow):
before the fixes every route carried one serious violation — `label-content-name-mismatch`
on the header brand and `target-size` on the workspace switcher — and the System
page was unreadable. Fixes:

| Area | Defect | Fix |
|---|---|---|
| Platform header brand | The link's `aria-label` repeated the brand in mixed case while CSS rendered it uppercase, so axe flagged WCAG 2.5.3 on all 9 routes at 768. | Removed the redundant label; the visible brand text (and logo alt at <sm) is the accessible name. Pinned by `PlatformHeaderBrand.test.tsx`. |
| Platform top bar @1024 | The full search label overlapped the "Jump to workspace" trigger (axe `target-size`: 12×44 visible); the search control was also unnamed once text was hidden. | Search text/⌘K now appear from `xl`; the icon-only control keeps `aria-label` at every width. Whole header fits at 1024. |
| Platform → System Maintenance @1024 | Five compact KPI cards were forced into `lg:grid-cols-5` (~150px each), breaking labels into vertical letters; the preflight diagnostics button was clipped. | Grid is `lg:grid-cols-3 xl:grid-cols-5`; the preflight row stacks until `xl`. Verified screenshot at 1024. |
| Compact `StatCard` | At 1024 the decorative icon + sparkline + trend period left ~4px for the label, so "Madrasas" rendered one letter per line on the platform dashboard. | Decorative icon and sparkline now return at `xl`; the compact trend label is an `xl`-only tooltip. Label column is `flex-1`. Pinned by two `StatCard` specs. |
| Multi-line selection cards | Many card-style `Button`s inherited `whitespace-nowrap`, so descriptions could not wrap: accounting quick-action types, all three enrollment wizard selection steps, Add User setup methods, the file drop-zone, and the KPI "click to view" label. | `whitespace-normal` (+ `h-auto` where needed); pinned by the enrollment Step 1/2/4, `AddUserModalStep3`, `DashedFileDropZone` and StatCard specs. |

After the fixes: **9/9 platform routes at both 768 and 1024 → 0 serious/critical axe,
0 page overflow**; system page and dashboard screenshots verified.

## 3d. Round 4 — full tenant tablet sweep

Swept **all 20 tenant routes at 768 and 1024** with the WCAG 2.2 AA axe tag set,
overflow and clipped-text measurement. One serious violation and one real clipping
defect surfaced; both are fixed:

| Area | Defect | Fix |
|---|---|---|
| Users → permissions matrix | The "All" column header showed `All` but switched its `aria-label` to `Deselect` once every module was granted, so axe reported `label-content-name-mismatch` on both tablet widths. | The accessible name now includes the visible "All" (`All: Deselect` when checked); the toolbar’s matching button was already correct. Pinned by a `PermissionMatrix` spec. |
| Finance → Reports widget subtitle | The comfortable widget header clipped `Financial Invoices • Sum (Cumulative Total)` (258 px vs 312 px) with no fallback, in en/ur/fa at 768/1024. | Wraps (`text-pretty`) with the full value in `title`; verified `clientWidth === scrollWidth`. |
| Platform header operator identity | Long operator name/email ellipsized with no tooltip (backlog from round 3). | Full name/email exposed as `title` on both the compact header trigger and the open menu; pinned by a `UserNavDropdown` spec. |

After: **20/20 tenant routes at both 768 and 1024 → 0 serious/critical axe,
0 page overflow**; remaining measured truncations are `sr-only` labels or table
cells that already carry a title fallback.

## 3e. Round 5 — dark-mode breadth

Swept **all 20 tenant routes at 1440 and 375 in dark mode** and **all 9 platform
routes at 1440 and 375 in dark mode** with axe. Four label-in-name failures surfaced:

| Area | Defect | Fix |
|---|---|---|
| Examinations → mobile cards | The primary action showed `VIEW` but its `aria-label` said `Edit exam: …`, so axe reported `label-content-name-mismatch` at 375. | The footer label is now `Edit` (`viewLabel={t("common.edit")}`), matching the action and its accessible name. Pinned by a card spec. |
| Users → mobile permission matrix | Each module's select-all button showed `Deselect` when fully granted but was named `All: <module>`. | The accessible name now starts with the visible verb (`Deselect: <module>` / `All: <module>`). Pinned by a mobile-row spec. |
| Platform header → search | At 1440 dark the full visible search copy/KBD was present while `aria-label` said only "Search console". | The label is applied only when the control is icon-only; at `xl` the visible text is the accessible name. |
| Platform header → brand | At 375 the brand text is `hidden sm:flex` and the link had no accessible name after removing the mismatched aria-label. | Added an `sr-only` product/console name inside the link; visible text still names it at `sm+`. |

After: **40/40 tenant dark checks + 18/18 platform dark checks → 0 serious/critical
axe, 0 page overflow**.

## 3f. Round 6 — RTL breadth and mobile reachability

- Full RTL sweep: **20 tenant routes in Arabic at 1440 and 20 in Urdu at 375** —
  `dir="rtl"` on every route, **0 page overflow, 0 serious/critical axe**.
- Mobile overlay audit at 375: Contacts add, Student enrollment, Task create,
  Finance form, Question create, Workshop create — all axe-clean.
- Mobile reachability scan of every primary/header action at 375 found three
  off-screen controls that axe cannot see (they are outside the viewport, not
  clipped nodes):

| Area | Defect | Fix |
|---|---|---|
| Examinations header | With Export/Import/Enter Marks/New Exam in one row, the primary **New Exam** CTA sat at `x=375`+ and was unclickable. | `ExaminationsPageActions` wraps (`flex-wrap`); verified on-screen (`x=159…284`) and clickable + test. |
| Obligations header | Same action cluster could push **New Collection** off-screen. | `flex-wrap` + test. |
| Contacts toolbar | The view/density/Columns controls overflowed; **Columns 4/38** ended at 456 px in a 375 viewport. | The layout-tool `role="toolbar"` wraps; re-scan of all 20 routes finds **0 off-screen buttons/links** + toolbar test. |

## 3g. Round 7 — reflow, reachability and settings sections

- **320 px reflow** (WCAG 1.4.10): all 20 tenant routes — 0 page overflow,
  0 serious/critical axe, 0 off-screen controls.
- **Reachability at 768/1024/1440**: tenant and platform — no off-screen
  primary actions (the platform 375 warning was a transient skeleton state;
  a settled re-scan is clean).
- **Settings sections at 375 and 768** (General / Institution / Theme):
  Institution exposed a real WCAG 2.5.3 failure on both logo and favicon
  uploaders — `aria-labelledby` pointed at the hidden file input, whose text is
  empty, so the visible "Drop image here or browse…" copy was not in the name.
  Removed the bogus `aria-labelledby`; the visible copy now names the button
  (the hidden input keeps its own label). Pinned by an upload-field spec.
  General and Theme sections are axe-clean at both widths.

## 3h. Round 8 — Reports tabs

Swept every module's **Reports** tab at 375 and 768 (16 modules × 2): no axe
serious/critical and no page overflow. The only defect class was long report-row
names ellipsized without a tooltip (`truncate` with no `title`):

- Fixed across `FinancialReportTable`, `FinancialReportSection`,
  `FacultyReportTables`, `AttendanceReportTables`, `HasanatDistributionTable`,
  `StudentReportTables` (two surfaces), `TrialBalanceTypeGroup`,
  `JournalRecentEntryCard`, and `SimpleTransactionHeader`.
- Accounting reports at 375 now show **0 untitled clipped text**; the Finance
  report rows already carried titles and wrap (`text-wrap break-words`).

## 3i. Round 9 — Setup tabs

Swept every module's **Setup** tab at 375 and 768 (16 modules × 2). No page
overflow; five defects found and fixed:

| Area | Defect | Fix |
|---|---|---|
| Attendance → calendar | Day buttons showed the Gregorian day and Hijri day (`1 21`) but the accessible name was only `2026-12-01`, so axe flagged `label-content-name-mismatch`. | Name is now `date day hijri` in visible order (plus the non-teaching suffix); test updated. |
| Finance → payment methods | Inactive chips kept the Button default solid primary background under `text-muted-foreground` (contrast fail), and the selected chip was primary-on-primary/10. | Active = solid primary + `text-primary-foreground`; inactive = `bg-card` + muted text. Verified axe 0. |
| Shared card headers (`CardTitleBar`, `SectionHeader`, `WidgetCardHeader`) | Titles truncated; the Students GR settings heading clipped at 375 (`241px` vs `266px`). | Titles wrap (`text-pretty`) instead of truncating; pinned by a `CardTitleBar` spec. |
| Students → Setup contact preview | Phone/email values clipped inside `bdi` with no full-value fallback. | Tooltips on both compact and inline phone/email variants; pinned by contact-action specs. |
| Sessions → catalog / finance invoice cards | Session-type and invoice-ID labels truncated without a tooltip. | Full value in `title` (catalog manager, invoice card, payment form). |

## 3j. Round 10 — platform settings, reflow, drawers

- **Platform Settings sections** (Global & TLS, Branding, Appearance & Theme,
  Modules, AI Assistant, Backup & Restore) at 375 and 768: all axe-clean after
  rebuilding the platform bundle — the Branding logo upload was already fixed in
  source, the running server was stale.
- **Platform 320 px reflow**: 8/9 routes clean; Madrasas pagination failed
  WCAG 2.5.8 `target-size` because the shared `ListPagination` controls sat
  `gap-1` apart (safe clickable space 23.4 px). Raised the shared row to `gap-2`
  (applies to tenant and platform pagination); Madrasas is now axe-clean at 320.
- **Detail drawers** at 375/768: Students and Tasks drawers axe-clean; the
  Examinations create modal (now reachable after round 6) is axe-clean.

## 3k. Round 11 — platform Appearance/Theme ARIA

Platform Settings sections were re-audited at **320, 375 and 768**. The
Appearance & Theme panel exposed two platform-copy drifts from fixes already
applied to the tenant console (2026-12-04 review, UX-20):

| Defect | Fix |
|---|---|
| The corner-radius Slider put `aria-valuetext` on the Radix **root** span (no slider role) → axe **critical** `aria-allowed-attr`. | Pass the text through `formatValueText` (thumb); the platform copy now matches the tenant one. |
| Chart-colour swatches used `aria-label` on plain `<span>`s without a role → axe **serious** `aria-prohibited-attr` ×5. | Each swatch now has `role="img"`. |

Verified: Appearance & Theme is **axe-clean at 320, 375 and 768**. A platform
`CornerStyleSelector` spec pins the slider placement so the copies cannot drift
again.

## 3l. Round 12 — public entry surfaces and shared chart card

- **Public/entry surfaces at 320 and 375**: tenant login, open-admissions (`/apply`),
  tenant-not-found, platform login — 0 overflow, 0 serious/critical axe.
- **Platform onboarding** at 320/375/768 and **tenant institution setup** at
  375/768 — clean.
- **DRY/SSOT fix:** the identical 83-line `ReportChartCard` existed in both
  `apps/platform-web` and `@mms/mod-analytics`. Moved the single implementation to
  `@mms/ui/app/ReportChartCard`, deleted both copies, removed the stale
  `@mms/mod-analytics` export entries, and updated every importer plus the shared
  test. Reports remain axe-clean at 375 (tenant finance) and 768 (platform), with
  0 overflow.

## 3m. Round 13 — platform ERD and duplication inventory

- **Platform → Schema ERD** audited at 320/375/768/1440: no overflow, but the
  zoom-reset button showed `100%` while its `aria-label` was only "Reset Zoom"
  (axe serious `label-content-name-mismatch` at every width). The accessible name
  now starts with the visible percent (`125% — Reset Zoom`); ERD is axe-clean at
  320 and 768. Pinned by the toolbar spec.
- **Duplication inventory:** a content hash over frontend `.tsx` files found 49
  identical groups. `ReportChartCard` was consolidated in round 12; most of the
  rest are 1-line re-export shims (`contact-action`, `routing`,
  module `WorkBatchTable` hosts). The remaining real duplicates are the
  migration-era `entry/Auth*` components and the branding stack; these are
  recorded as the next DRY candidates rather than moved in this round.

## 3n. Round 14 — shared entry components

Follow-up to the round-13 duplication inventory: the eight `entry/Auth*` /
`EntryPageHead` components were byte-identical in both consoles. Moved the single
implementation to **`@mms/fe-core/entry`**, deleted both app copies, rewrote the
two `components/entry/index.ts` barrels, and pointed every deep import and both
entry-component test files at the shared barrel (`./entry` package export added).

Verified: tenant login, open-admissions and platform login render correctly and
are axe-clean at 375; both consoles’ entry specs pass; package-boundary,
core-package and shared-UI ratchets stay green.

Remaining duplicate groups are the migration-era **branding stack** (identical
`Brand*` components in both consoles) and intentional one-line re-export shims
(`contact-action`, `routing`, module `WorkBatchTable` hosts).

## 3o. Round 15 — shared chart tooltip

`ChartTooltip` was a byte-identical 88-line composite in both consoles. Moved the
single implementation to **`@mms/ui/app/ChartTooltip`**, deleted both app copies,
and pointed the dashboard/chart primitives (tenant and platform) at the shared
path. Recharts tooltips remain the same visually; the shared-UI and code-norm
ratchets stay green.

## 3p. Round 16 — sidebar and session-chrome consolidation

- `BulkSelectionStatusAction` already existed in `@mms/fe-core`; the two app-local
  copies were dead duplicates (only their own tests imported them). Deleted copies
  and tests, moved the single spec to `@mms/fe-core`, pruned the stale shard-timing
  entries.
- Moved the duplicate `SessionTimeoutModal` localization facade to
  `@mms/fe-core/components/SessionTimeoutModal` and updated both session hooks +
  their mocks.
- Moved `SidebarNavItem` and the 250-line `AppSidebarNav` renderer to
  `@mms/fe-core/components`; both shells now import the shared renderer, and the
  shared spec lives with the component.

## 3q. Round 17 — shared theme controls

`ThemeModeSelector` and `CornerStyleSelector` were identical in both consoles
(and had both been edited twice during earlier RTL fixes). Moved the single
implementations to **`@mms/fe-core/components/branding/`**, updated the tenant
`ThemeSettings` and platform `PlatformThemeSettingsPanel` imports, moved their
specs into fe-core, and deleted the four app copies.

Verified: tenant Theme and platform Appearance & Theme are axe-clean at 375 with
no overflow; the shared selector specs pass.

## 3r. Round 18 — shared motion policy

`MotionPreferences` (the `LazyMotion`/`MotionConfig` reduced-motion wrapper) was
duplicated in both consoles. Moved it to
**`@mms/fe-core/components/MotionPreferences`**, updated the tenant `AppLayout`,
the platform apex routes and platform `App`, moved its spec to fe-core, and
deleted both app copies. The PWA precache gate is re-run because this module is
the boundary that keeps the framer-motion vendor chunk out of the entry closure.

## 3s. Round 19 — shared route announcer

`RouteAnnouncer` (the client-navigation live region, an a11y component) was a
98-line duplicate in both consoles. Moved it to
**`@mms/fe-core/routing/RouteAnnouncer`**, deleted both app copies, pointed both
`RouterBridge` implementations at the shared component, and moved the spec to
fe-core.

## 3t. Round 20 — shared branding subset

Lifted the self-contained part of the duplicated branding stack into
**`@mms/fe-core/components/branding/`**: contrast matrix, color field/import
modal, semantic preview tabs (actions/dashboard/document/table), colorblind SVG
filters, derived tokens, field hint, identity preview, and social-links editor,
plus the pure `brandColorPanelShared` helper. App files that still need
app-specific branding (stores, preset persistence, image upload, panel
composition) import the shared pieces.

Verified: tenant Theme/Institution and platform Appearance/Branding sections at
375 are axe-clean with no page errors and no overflow; both app branding suites
and the shared branding spec pass.

## 3u. Round 21 — branding composition lifted

Normalized the tenant copies of the branding `TranslationFunction` import to the
canonical `@mms/fe-core/i18n` type (it was a re-export), then lifted the remaining
composition into `@mms/fe-core/components/branding/`: harmony bar, color panel,
panel sections, preset picker, save-preset modal, custom-presets grid, semantic
preview and its toolbar. Self-package imports inside fe-core were converted to
relative paths so the package's own Vitest run resolves them.

The only remaining branding duplication is the app-specific save/upload layer
(`BrandingShared`, `BrandingImageUploadField`, `BrandingIdentitySections`, theme
sections), which depends on each console's db/image helpers.

Verified: tenant Theme at 375/768, tenant Institution at 375, platform
Appearance & Theme at 375, platform Branding at 768 — **0 serious/critical axe,
0 overflow, no page errors**; fe-core and both app branding suites pass.

## 3v. Round 22 — branding stack fully shared

Finished the branding consolidation: normalized the remaining tenant
`TranslationFunction` type imports, switched `BrandingShared` to the canonical
fe-core db helper, adopted the platform's stop-propagation fix in
`BrandingImageUploadField`, and moved the last eight files — `BrandingShared`,
`BrandingImageUploadField`, `BrandingIdentitySections` and the four theme-settings
sections — plus their specs into `@mms/fe-core/components/branding/`.

Both app `components/branding/` directories are now empty and removed; settings
and onboarding import the shared stack directly. Internal fe-core imports use
relative paths so the package's own Vitest run resolves them.

Verified: tenant Theme/Institution, platform Appearance & Theme/Branding and
platform onboarding at 375/768 — **0 serious/critical axe, 0 overflow, no page
errors**. fe-core branding suites now hold 16 passing specs.

## 3w. Round 23 — integration panels and descriptor sections

- Platform messaging preferences now import the **Email/SMS integration panels
  from `@mms/mod-messaging`** instead of the identical app-local copies; the
  platform-only WhatsApp panel, hooks and types stay local. Panel tests were
  repointed at the module implementation.
- `EntityDescriptorSections` was duplicated because it reached into each app's
  entity registry. Moved the single implementation to
  **`@mms/fe-core/components/EntityDescriptorSections`** and replaced the hidden
  registry lookup with an explicit optional `resolveDescriptor` prop; platform
  call sites already pass the descriptor, so behavior is unchanged.

## 3x. Round 24 — shared descriptors and router bridge

- Moved the duplicated `examinationDescriptors`, `platformDescriptors` and
  `platformSettingsDescriptor` into `@mms/fe-core/components/descriptors/`; both
  app descriptor barrels now re-export the shared definitions, and the platform
  barrel no longer double-exports the settings descriptor.
- Moved `RouterBridge` and its `useScrollToTopOnNavigate` hook into
  `@mms/fe-core/routing/`; both apps import the shared bridge and their App specs
  mock the shared path.

## 3y. Round 25 — auth flows, backup label and 768 tables

- Auth flow pages — forgot password, two-factor, force password change — audited
  at 320/375 in light and dark: 0 serious/critical axe, 0 overflow.
- Tenant Settings → Backup & Restore at 320 exposed a `label-content-name-mismatch`:
  the drop zone label carried `aria-label="Restore from file"` while displaying
  the full drop instruction. Removed the redundant override; the visible text now
  names the control. Backup & Restore is axe-clean at 320/375/768.
- The remaining “768 tables scroll” backlog item was re-measured: the Students
  table at 768 renders **11 columns** (1,490px of required width inside a 684px
  container). Horizontal scrolling inside the table region is the sanctioned and
  readable behaviour; forcing a fit would collapse columns to unusable widths.
  Recorded as accepted, not a defect.

## 3z. Round 26 — full-route regression sweep

Ran the complete route set at **320/375/768/1440** in the light theme:

- **22 tenant routes** (dashboard, all work modules, finance, settings, profile,
  notifications, messaging, trash, setup) — 88 passes
- **11 platform routes** (dashboard, users, workspaces, consolidation, activity,
  system, settings, ERD, design system, onboarding) — 44 passes

All pages were checked for serious/critical axe findings, document overflow and
page errors; all were clean at settled state. Added a `BackupImportSection` unit
spec pinning the round-25 label fix (visible drop text names the control; no
`aria-label` override). A first sweep sampled `/finance`
during its entrance animation and caught a transient contrast failure on avatar
initials; re-running the settled page at all four widths is axe-clean, so this is
an animation-timing artefact rather than a persistent contrast defect.

## 3aa. Round 27 — sortable header chevron

Sortable table headers rendered the label and the sort chevron as siblings in a
flex row; when the authored column width was tight the label consumed the space
and clipped the chevron. Wrapped the label in a `min-w-0 truncate` span with a
`title` fallback, keeping the 12px chevron reserved. Verified the sessions table
still renders headers and remains axe-clean with no overflow at 1440.

## 3ab. Round 28 — print media and widget landmarks

Auditing `/finance` under `emulateMedia({ media: "print" })` exposed an
`aria-prohibited-attr` on the revenue dashboard card: `WidgetCard` put
`aria-labelledby` on a role-less `<div>`. `WidgetCard` now renders
`role="group"` whenever `ariaLabelledby` is supplied (consumer roles still win),
keeping the accessible name valid without adding a landmark per widget.

Verified: `/finance` print at 375/768 and dashboard print/screen at 768/1440 are
axe-clean with no overflow; `WidgetCard` spec pins the group role.

## 4. Verification

```bash
pnpm typecheck                 # 56/56
pnpm lint                      # 31/31
pnpm check:i18n                # 10,472 keys, 0 missing in ar/ur/fa
node .agent/skills/mms-ui-ux-design/scripts/check-bidi-classes.mjs   # 0
node scripts/check-shared-ui.mjs                                     # 0
node scripts/check-code-norms.mjs                                    # all ratchets held
```

Focused suites: `@mms/ui` 209 tests; `mms-platform-web` 1,242; `mms-tenant-web` 1,612
(+2 skipped) including the Theme/Corner/StatCard specs; `@mms/fe-core` 573; Hasanat
frontend 33; analytics 262 (including `ReportChartCard`); IAM 120 (including
`PermissionMatrix` / `PermissionMatrixMobileRow` / `RolesListSidebar` / `AddUserModalStep3`); enrollment wizard
Step 1/2/4; tasks 89 (including the new title-column spec); contract i18n gate.

Rendered: fresh breadth capture across 20 tenant + 9 platform routes at 1440/375,
light/dark — **0 page overflow**, **0 serious/critical axe**; the money route group
(including Hasanat) passed the `a11y` Playwright spec; the Hasanat Setup page and
Create-Denomination modal scanned **0 violations** (WCAG 2.2 AA tag set). Round 2
added 1440/1024/768/375 captures for dashboard/contacts/students/faculty/tasks and
ar/ur/fa captures for the five core surfaces — all **0 page overflow** and **0 axe
serious/critical**; the settings Fa theme/corner labels now wrap (the 3–10 px residual
`scrollWidth` is Nastaliq glyph overhang, not clipped text). Dark-mode sweeps of all
20 tenant routes at 1440/375 and all 9 platform routes at 1440/375 are also clean
after round 5 (58/58 checks).

## 5. False positives confirmed (do not “fix”)

- 16 px checkbox/sort header targets report as small, but `Checkbox` and
  `ModuleTableHeaderCell`/`TableHead` carry a 44 px `::after` hit overlay.
- `sr-only` labels (“Loading…”, “Change photo”, contact-action names) report as
  clipped because they are intentionally 1 px wide.
- TanStack Query DevTools’ floating button (40 px, dev-only) is not app UI.

## 6. Remaining backlog

- `WorkspaceIdentityCell` header cells still ellipsize long name/subtitle/subdomain
  combinations at 1440; the full value is available via the row/cell title. Confirm
  whether the table should widen or expose a disclosure.
- The platform design-system gallery still contains demo-only English strings
  (`Input`, `Form select`, …); it is an internal catalogue, not tenant copy.
- `FormField.aiHint` has no consumers yet; the new `aiHintLabel` contract must be
  supplied when the feature is first used.
- At 768 px the tenant directory tables stay in table mode and scroll horizontally;
  measurement showed 11 columns / 1,490 px required inside 684 px, so this is the
  sanctioned readable behaviour and has been accepted (round 25) rather than
  forced to fit.
- The platform header still ellipsizes long operator names at 1024, but the full
  value is now available as a tooltip on both the trigger and the account menu.
- Remaining multiline `Button` candidates without `whitespace-normal`
  (`StatisticsGrid` add-card, `AutoGradingResultRow`, contact-picker rows) were
  checked and either truncate with a title or contain only short labels.
