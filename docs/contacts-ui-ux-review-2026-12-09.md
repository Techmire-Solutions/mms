# Contacts Module UI/UX Review — 2026-12-09

Independent, rendered + static UI/UX review of the Contacts module
(`packages/modules/contacts/src/frontend/tenant/**`) and the app-level contact
surfaces that wrap it (`apps/tenant-web/src/components/contactLink/**`,
`contact-action/**`, `providers/ContactsHostProvider.tsx`).

| | |
| --- | --- |
| Snapshot | `main` @ `62d591c40`, clean tree at start |
| Environment | local Docker Postgres 16 + Redis, API `:3000`, tenant Vite `:5173`; Chromium (Playwright, headless), reduced motion |
| Fixture | synthetic tenant `uiuxreview6765403787` — 20 seeded contacts + the onboarding admin, 20 students/faculty/sessions/invoices so cross-module pickers are populated |
| Corpus | 40 captures over the Contacts surfaces; 1440/1024/768/375, light + dark, en/ar/ur (RTL) |
| Evidence | `.logs/ui-ux-review-2026-12-09/` (gitignored) — `manifest.json` metrics + `screens/` corpus; before/after pairs for the Files-tab fix |
| Method | rendered Playwright pass + axe (WCAG 2.1/2.2 A/AA) + DOM measurements (overflow, clipped text, element boxes) + static gates below |

## 1. Baseline gates

| Gate | Command | Result |
| --- | --- | --- |
| BiDi logical classes | `node .agent/skills/mms-ui-ux-design/scripts/check-bidi-classes.mjs packages/modules/contacts/src/frontend` | ✅ 397 files, 0 violations |
| i18n completeness | `pnpm run check:i18n` | ✅ 10,497 keys; 0 missing/EN-fallback in ar/ur/fa |
| Unused-key ratchet | `pnpm run check:i18n-unused` | ✅ 286 (baseline 286) |
| Code norms | `node scripts/check-code-norms.mjs` | ✅ all ratchets held (5,428 files) |
| Shared UI governance | `node scripts/check-shared-ui.mjs` | ✅ 0 duplicate/orphaned UI, single table engine |
| Work-directory convergence | `pnpm run check:work-directory` | ✅ 0 bespoke row actions, 0 dual-render lists, 0 hand-rolled tables |
| Frontend structure | `pnpm run check:frontend-structure` | ✅ all ratchets held |
| Forms | `pnpm run check:forms` | ✅ clean |
| Contacts typecheck | `pnpm --filter @mms/mod-contacts typecheck` | ✅ |
| Contracts typecheck/build | `pnpm --filter @mms/contracts typecheck` / `build` | ✅ |
| Contacts lint | `pnpm --filter @mms/mod-contacts lint` | ✅ 0 problems |
| Contacts frontend suite | `pnpm --filter @mms/mod-contacts exec vitest run --config vitest.frontend.config.ts src/frontend/tenant` | ✅ 158 files / 546 tests |
| Raw hex / arbitrary colour classes | static grep over the contacts frontend | ✅ 0 |
| Hardcoded copy (`placeholder`/`aria-label`/`title`/text nodes) | static grep over the contacts frontend | ✅ 0 |

## 2. Verdict

**No P0/P1 findings.** The module is structurally sound: three-tier scaffold,
shared toolbar/table/cards/drawer/form primitives, descriptor-driven columns,
virtualized lists, 4-locale copy, BiDi-clean markup, and 44 px touch targets.

Six defects were found and fixed in this pass — two P2 user-visible bugs
(pagination strand, raw i18n keys), one P2 shared-primitive accessibility defect
(axe serious), and three P3 state/quality defects. The rendered corpus now shows
**0 axe serious/critical violations and 0 horizontal overflow** across all 40
captures. Remaining work is backlogged in §6 (no redesign required).

## 3. Fixed findings

| ID | Pri | Surface | Defect | Fix | Pinning test |
| --- | --- | --- | --- | --- | --- |
| **C-01** | P2 | Work directory → pagination | Deleting the last row(s) of a page emptied it, hid the pager (gated on the page slice's row count) and stranded the operator on an out-of-range page with only the first-run empty state. | Pager is gated on the server `total`; `resolveDirectoryPageClamp` moves an emptied page to the last page with rows (or page 1 when the directory is empty). | `directoryPageClamp.test.ts`, `useContactsDirectory.test.tsx`, `ContactsList.pagination.test.tsx` |
| **C-02** | P2 | Form/drawer → Files tab | The Contact form's Files tab rendered the literal key `contacts.detail.uploadTerms`. The canonical EN pack had the key but the runtime route packs did not: `viewFile`, `uploadTerms`, `fileTooLarge`, `unsupportedFileType` (and the new `metrics.unavailable`) were missing, so file-size/type errors would also ship as raw keys. | Added the five keys to the contacts runtime pack; rebuilt `@mms/contracts`; added a ratchet that fails when a canonical `contacts.*` key is absent from the contacts route pack. | `contactsRuntimePack.test.ts`; rendered before/after screenshots |
| **C-03** | P2 (a11y) | vCard + CSV import dialogs | axe **serious** `label-content-name-mismatch` (WCAG 2.5.3) on the shared dropzone: the accessible name was `"{title} {description}"` while `textContent` concatenated the two block elements with no whitespace (`"Drop filesPDF or images"`). | `DashedFileDropZone` now emits an explicit space text node between the title and description so the visible copy matches the name. | `DashedFileDropZone.test.tsx`; axe re-run → 0 violations |
| **C-04** | P3 | Command-centre KPI band | On a failed metrics query, server-backed counts rendered a believable **`0`** (only `isLoading` was masked). | Error renders `—` for server counts plus a `role="status"` line ("Contact metrics unavailable") and a Retry action; new key in all four locales. | `ContactsCommandMetrics.test.tsx`; rendered `contacts-metrics-error-*` capture |
| **C-05** | P3 | Work directory → bulk delete/restore | The whole selection was cleared on any outcome, including partial failures. Rows the server kept (`blocked`) or could not restore (`conflicts`) lost their selection, forcing the operator to find them again before retrying. | Bulk actions now return the per-row outcome; `retainSelectionOnFailure` keeps exactly the failed/blocked ids selected, clears on full success, and keeps everything when the request itself failed or the server under-reported ids. | `bulkSelectionRetention.test.ts`, `useContactsPageDeleteActions.test.tsx` |
| **C-06** | P3 | Page shell | `ContactsPageSkeleton.tsx` was dead code (no importer; the route uses a lazy loader + app fallback). | Removed. | typecheck |

### C-01 detail

`ContactsList` previously gated the pager on `workContacts.length > 0`; the shell
renders `ListPagination` only when that flag is true. Page size is 50
(`contactsModuleManifest.ts:130`), so the shape is easy to reach: a tenant with
51 contacts, delete the single row on page 2 → empty page, `total: 50`, pager
gone. `useContactsDirectory` now runs a render-safe effect once the page settles:

```ts
const clampedPage = resolveDirectoryPageClamp({
  page: directoryPage,
  rowCount: workContacts.length,
  total: workPageData.total,
  limit: workPageData.limit,
});
if (clampedPage !== null) setDirectoryPage(clampedPage);
```

`keepPreviousData` means the effect never fires on the previous page's rows, and
the helper returns `null` once the clamped page is in range (no loop).

### C-02 detail

The English UI is not served from `appTranslationsEn.ts`: boot registers a core
pack, then `ensureEnglishModulePackForPath("/contacts")` merges
`en-contacts-modules`. `check:i18n` compares the canonical EN file against
ar/ur/fa, so a key that never reached the split packs passes CI and renders as
its own name. The four pre-existing keys were confirmed by a direct
canonical-vs-pack diff; the fifth (`contacts.metrics.unavailable`) was added by
C-04 and would have failed the same way.

The split packs are marked “Generated … Do not edit by hand”, but **no generator
is committed** (`scripts/i18n/` contains only the two checkers), which is how the
drift survived. The new `contactsRuntimePack.test.ts` ratchets the contacts
prefix; extending it to every route pack is backlog **B-2**.

### C-03 detail

Both dialogs render the shared `DashedFileDropZone`. axe compares the
`aria-label` against `textContent`; adjacent `<p>` elements have no implicit
whitespace in `textContent`, so the visible copy read as
`"Upload .vcf fileDrag & drop or click to browse"` while the name was
`"Upload .vcf file Drag & drop or click to browse"`. The explicit space node
fixes the mismatch for every consumer (contacts import, module CSV import, drawer
attachments) without a layout change.

## 4. Conformance matrix

| Surface | Scaffold / structure | Tokens | BiDi | Touch floor | States / a11y | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| Page header, tiers, metrics | `ModuleTierPage` + shared header actions; 3 tiers | semantic only | logical | 44 px | skeleton → loaded; KPI error now explicit | ✅ |
| Work toolbar | `ModuleWorkToolbar` (search · filters · trash · view · columns) | semantic | logical | 44 px (`::after` overlays on 16 px checkboxes/sort headers) | chips, counts, clear | ✅ |
| Table | `WorkBatchTable`, sticky name, resize/reorder, virtualized >30 | semantic | logical | 44 px sort targets | empty/loading/error/fetching; pagination (fixed); needs horizontal scroll at 1024/768 (B-7) | ✅ |
| Cards | `ModuleDirectoryCards` + `DirectoryCard` | semantic | logical | 44 px | virtualized; mobile default | ✅ |
| Bulk dock | `BulkSelectionBar` + tag modal | semantic | logical | 44 px | partial-outcome selection (fixed) | ✅ |
| Trash | `ModuleTrashToggle` (`aria-pressed`) + empty state | semantic | logical | 44 px | archived banner, restore | ✅ |
| Detail drawer | `DetailDrawerShell` (Sheet desktop / bottom sheet mobile), 3 detail tabs | semantic | logical | 44 px | focus-into drawer, focus return, Esc | ✅ |
| Detail sections | hero, notes, extended profiles, phones/emails/addresses, timeline, files | semantic | logical | 44 px | archived state, quick messaging | ✅ |
| Form | `FormModal` (11 tabs), validation summary → tab focus, footer hint chip (neutral), discard guard | semantic | logical | 44 px | per-tab error counts, dirty guard | ✅ (tab-rail affordance backlog B-1) |
| Form collections | shared `FormCollectionShell` cards (phones, emails, addresses, bank, education, experience, skills, socials, files, relationship) | semantic | logical | 44 px | add/remove, upload limits, Files copy (fixed) | ✅ |
| Duplicates | virtualized list >30, search, tier tabs, batch/merge-all confirms | semantic | logical | 44 px | loading/error/empty/partial-load | ✅ |
| Import | vCard dropzone + CSV mapping dialog | semantic | logical | 44 px | progress `role="status"`, partial failure panel | ✅ (axe fixed) |
| Sync | Google connect/setup/connected, Apple VCF panel, conflict diff | semantic | logical | 44 px | offline/pending/conflict banners | ✅ (Setup → Sync captured) |
| Setup | preferences sub-tabs + dirty discard dialog | semantic | logical | 44 px | read-only message | ✅ |
| Reports | shared `ModuleReportsTier` in the active tab | semantic | logical | 44 px | loading/error inside tab | ✅ |
| Cross-module picker | `ContactPicker` create/edit inside forms | semantic | logical | 44 px | server search, empty/create states | ✅ |

## 5. Rendered corpus and measurements

- **40 captures** — Work (table, cards, filters, columns, trash, bulk, metrics
  error, 1024 + 768), drawer (overview + all tabs), form (basic + all 11 tabs),
  duplicates, import menu/vCard/CSV, setup preferences + sync, reports, dark,
  375 mobile cards/filters/drawer, ar 1440 and ur 375 RTL.
- **axe serious/critical: 0** on every capture (WCAG 2.1/2.2 A/AA tags).
- **Horizontal overflow: 0** on every capture (1440/1024/768/375).
- **No raw i18n keys** in the final corpus (`contacts.detail.uploadTerms` fixed;
  the “before” screenshot is kept as `contacts-form-files-before-fix.png`).
- **Element-box caveat:** the harness flags 16×16 checkboxes and 16 px-high sort
  header buttons as “small targets”. Both are false positives: `Checkbox` and
  `ModuleTableHeaderCell` extend the hit area to 44×44 with an `::after` overlay
  (`after:h-11 after:w-11` / `after:h-11`), which is why they pass the pointer
  target rule while keeping the row dense.
- **Truncation caveat:** the flagged `width=1` spans are `sr-only` labels inside
  the messaging button group, not clipped copy.
- **1024/768 table geometry:** the directory is 980 px wide inside a 698 px
  scroller (`overflow-x: auto`), and the pinned Actions column
  (`position: sticky; inset-inline-end: 0`) covers the trailing ~52 px of the
  WhatsApp header at scroll 0, so the header reads "WHATSAP". Page-level
  overflow stays 0 and the table is scrollable, but a pinned column without a
  divider reads as clipped content — backlog **B-7**.
- **CLS observations (dev-mode, reduced motion):** most LTR surfaces 0–0.04;
  dark Work 0.12; injected metrics error 0.14; 768 Work 0.08; 1024 Work 0.27;
  **Urdu 375 Work 0.36**. Resize/locale steps accumulate in this dev harness
  (the lazy language pack and font swap land after first paint) — this pass does
  not claim a production regression; it is backlog **B-5** to confirm with the
  production RUM sampler (`packages/fe-core/src/reporting/webVitals.ts`).

## 6. Backlog (not implemented)

| ID | Pri | Item | Why / acceptance |
| --- | --- | --- | --- |
| B-1 | P2 | Form tab rail affordance | The contact form has 11 tabs; at 1440×900 the rail shows through “Relationship” and the last two (Bank Details, Files) sit below the fold with no scroll shadow/scrollbar. Acceptance: the rail communicates overflow (shadow or visible scrollbar) or all tabs are reachable without guessing. Owner: shared `FormModal`. |
| B-2 | P2 | Runtime-pack generator + repo-wide ratchet | The split English packs are hand-maintained with no committed generator; `check:i18n` cannot see pack drift. C-02 is fixed for `contacts.*` only. Acceptance: a committed generator (or a script) plus a ratchet covering every route pack. |
| B-3 | P3 | `en-modules` union pack completeness | 2,267 canonical keys are absent from the runtime union overall (core/auth/theme keys load from another pack, but module keys can drift like contacts did). Measure against the actual boot composition before ratcheting. |
| B-4 | P3 | System tag naming | Module-managed faculty tags render as `faculty-Teacher` (contracts format). Consider `Faculty · Teacher`; changing the stored tag needs a reconcile/migration pass, so it is not a UI-only edit. |
| B-5 | P3 | RTL mobile CLS | Urdu 375 Work recorded 0.36 (0.50 on an earlier cold run) in dev. Confirm with production RUM; investigate font swap (`unicode-range` / `font-display`) before changing layout. |
| B-6 | P3 | KPI band tier consistency | “Shown (filtered)” only renders on the Work tier, so the band changes 5→4 cards when switching tiers. Decide whether the count should persist (labelled as unfiltered) or the band should keep a fixed card count. |
| B-7 | P2 | Sticky Actions column over the table at 1024/768 | Measured at 1024: table 980 px / scroller 698 px; pinned Actions (`sticky; inset-inline-end: 0`) overlaps the WhatsApp header by ~52 px and hides the Email column until scrolled. Acceptance: a divider/shadow marks the pinned column (or the table reserves its width), with the header text never clipped. Owner: shared `WorkBatchTable` / `ModuleTableHeaderCell`. |

## 7. Verification

| Check | Result |
| --- | --- |
| `pnpm --filter @mms/mod-contacts typecheck` | ✅ |
| `pnpm --filter @mms/mod-contacts lint` | ✅ 0 problems |
| `pnpm --filter @mms/mod-contacts exec vitest run --config vitest.frontend.config.ts src/frontend/tenant` | ✅ 158 files, 546 tests |
| `pnpm --filter @mms/ui exec vitest run src/app/DashedFileDropZone.test.tsx` | ✅ 3 tests |
| `pnpm --filter @mms/contracts exec vitest run src/i18n/contactsRuntimePack.test.ts` | ✅ 1 test |
| `pnpm --filter @mms/contracts build` | ✅ dist rebuilt (packs + d.ts) |
| `pnpm run check:i18n` | ✅ 10,497 keys, ar/ur/fa complete |
| `pnpm run check:i18n-unused` | ✅ 286 (baseline held) |
| `node scripts/check-code-norms.mjs` | ✅ all ratchets held |
| `node scripts/check-shared-ui.mjs` | ✅ |
| `pnpm run check:frontend-structure` / `check:work-directory` / `check:forms` | ✅ |
| BiDi sweep | ✅ 397 files, 0 physical classes |
| Rendered axe | ✅ 0 serious/critical across 40 captures |
| Rendered overflow | ✅ 0 across 1440/1024/768/375 |
| Gating Playwright specs (`a11y-populated`, `responsive-authenticated`, `contacts-import-export`) | **not run** — the same surfaces were audited through the review harness (axe + measurements); run them in CI before release |

## 8. Reproduction

```bash
# stack (local only)
docker compose up -d postgres redis
pnpm --filter mms-api exec tsx src/scripts/migrateDb.ts
./restart_servers.sh --foreground            # API :3000, tenant :5173

# seeded review tenant + contacts-only corpus
UIUX_REVIEW_RUN=2026-12-09 node e2e/scripts/capture-ui-ux-review.mjs --provision
UIUX_REVIEW_RUN=2026-12-09 node e2e/scripts/capture-ui-ux-review.mjs --capture-contacts
```

`--capture-contacts` is self-contained (no platform console needed): it signs in,
walks every Contacts state, injects the metrics failure, and writes
`.logs/ui-ux-review-2026-12-09/{manifest.json,screens/}`. It refuses non-local
`BASE_URL`s, matching the harness safety contract.

## 9. Scope notes

- No schema, migration, API-contract, or design-token value changes.
- One shared primitive was changed (`DashedFileDropZone`, `packages/ui`): a
  whitespace text node that fixes a serious accessibility violation for every
  consumer. Its existing tests pass and no markup contract changed.
- The app-level `components/contactLink/**` wrappers are one-line re-exports of
  the module components and inherit every fix.
