# UI/UX Rules & Skills Review — 2026-12-05

**Status:** complete — all UI/UX-owned rules and skills reviewed, High/Medium findings fixed in the canonical sources, mirrors regenerated, gates green. Residual follow-ups are listed in §7.

**Scope:** the 13 rules and 15 skills that own UI/UX norms, plus their 7 reference/example files. Canonical bodies live in `.cursor/rules/*.mdc` and `.agent/skills/*/`; the `.agent/rules`, `.claude`, `.cursor/skills`, and `.dsh` trees are generated. Feature/domain skills that merely *consume* UI primitives (`mms-background-jobs`, `mms-platform-console`, domain modules) are out of scope; their remaining stale paths are counted in the residual backlog (§7, UXR-X1).

## 1. Verdict

| Dimension | Grade | Evidence |
|---|---|---|
| Structure, mirrors, trigger boundaries | **A** | `verify-rules-integrity.mjs` green: 51 skills, 24 rules, byte-identical `.agent`/`.claude`/`.cursor`/`.dsh` mirrors, enforced `Use when…` + `Do NOT use for…` descriptions |
| Factual accuracy before this review | **D** | 37 confirmed findings (12 High, 21 Medium, 4 Low): nonexistent components, stale paths/aliases, wrong API contracts, and wrong counts/commands |
| Factual accuracy after remediation | **A−** | every UI/UX backticked path now resolves exactly (`STRICT MISMATCHES: 0`); all cited components exist; sample props verified against source |
| Coverage of the UI/UX surface | **B+** | tokens, BiDi, a11y, forms, modules, reports, templates, notifications, i18n are owned; empty/loading/error states are covered inside those rules rather than as a separate norm (acceptable) |
| Enforcement | **B** | BiDi, shared-UI, code-norms, form ratchets and axe are real gates; component *names* still have no gate; this review added an exact-path gate for this corpus |
| Context economy / duplication | **B** | one duplicate BiDi table was collapsed to a pointer; two small restatements remain in `mms-frontend` and `mms-settings-i18n` (advisory pointers, see §7) |

**Root cause of the drift:** the module-extraction commits (#457–#473) moved pages, forms, and print surfaces from `apps/tenant-web/...` into `packages/modules/*/src/frontend/...`, but the UI/UX standards were not updated. The verifier did not catch it because `pathExists()` accepts a **basename** match anywhere in the repo — `apps/tenant-web/src/components/common/data-table/DataTable.tsx` passed because `packages/fe-core/src/components/data-table/DataTable.tsx` exists.

## 2. Inventory reviewed

**Rules (13):** `mms-ui-ux-design`, `mms-shared-ui`, `mms-form-architecture`, `mms-module-architecture`, `mms-settings-i18n`, `mms-fields`, `mms-reports`, `mms-hooks`, `mms-document-templates`, `mms-dry`, `mms-performance`, `mms-completion-review`, `mms-agent-universal`.

**Skills (15):** `mms-ui-ux-design`, `ui-ux-pro-max`, `mms-shared-ui`, `mms-a11y-smoke`, `mms-form-architecture`, `mms-module-page`, `mms-module-work`, `mms-module-setup`, `mms-settings-i18n`, `mms-frontend`, `mms-reports-export`, `mms-document-templates`, `mms-fields-registry`, `mms-notifications`, `mms-i18n-completeness`.

**Aux files:** `mms-ui-ux-design/references/{bidi-tokens,modern-ui-ux-2026}.md`, `mms-form-architecture/references/form-collection-patterns.md`, `mms-module-page/examples/TemplateModulePage.tsx`, `mms-module-page/references/module-manifest-and-routing.md`, `mms-module-work/references/work-directory-ratchets.md`, `mms-frontend/references/frontend-review.md`.

## 3. Method

1. Read every rule and `SKILL.md` in full, then every reference/example each skill names.
2. Fact-check every concrete claim against the tree: paths (case-sensitive), exported symbols, component props, package subpath exports, pnpm aliases, test filenames, section cross-references, token values, counts.
3. Two independent fact-check passes (rules; skills) with evidence required per finding; findings re-verified by hand before editing.
4. Run the gates: standards verifier, strict-path audit, BiDi sweep, shared-UI governance, code-norm ratchets, design-data validator.
5. Fix in the canonical sources, regenerate mirrors with `sync-all.sh`, re-run the verifier. No application code, schema, or token values were changed.

## 4. Fixed findings — High

An agent following any of these would import a missing module, write a sample that does not compile, or lose a permission gate.

| ID | Artifact | Defect (before) | Fix / evidence |
|---|---|---|---|
| UXR-H1 | `mms-ui-ux-design.mdc` §1 | `DetailSheet` cited as a primary read surface — **does not exist** anywhere in source | Replaced with `DetailDrawerShell` (+ `DetailDrawerArchivedBanner` / `EntityArchivedBanner`) |
| UXR-H2 | `mms-ui-ux-design.mdc` §1; `mms-module-architecture.mdc` §3 | `WarningCallout` cited for archive/feedback — **does not exist** | Archive chrome now names `DetailDrawerArchivedBanner` / `EntityArchivedBanner`; feedback state uses `PageHelpCallout` |
| UXR-H3 | `mms-ui-ux-design.mdc` §1; `mms-dry.mdc` §1 | `DirectoryCard`, `EntityCardsGrid`, `EntityCardFooterActions`, `EntityCardMetadata` cited — only `DirectoryEntityCard`, `ModuleDirectoryCards`, `DirectoryCardFooterActions`, `DirectoryCardMetadata` exist | Names replaced; `ModuleDirectoryCards` named as the grid (`EntityCardsGrid` was a props interface only) |
| UXR-H4 | `mms-ui-ux-design.mdc` §1; `mms-shared-ui.mdc` §1–§2 | Tenant `components/ui/` façades described as live; directory is **absent** and `check-shared-ui` scans 0 façade files | Both rules now state direct `@mms/ui` imports and mark the façade layer retired |
| UXR-H5 | `mms-module-architecture.mdc` §3, §8; `mms-module-work` skill + ratchet reference | `ModuleUniversalBulkActionBar` cited in five places — **does not exist** (live stack is `ModuleWorkBulkActionBar` + `BulkSelectionBar`) | Replaced; "two-layer bulk chrome" now names the real two layers |
| UXR-H6 | `mms-form-architecture.mdc` §4 | `mapZodFormErrors` at `apps/tenant-web/src/lib/forms/…` / `@/lib/forms/…` and `mapApiFormError` at `@/lib/forms/serverFormErrors` — both absent | Pointed at `packages/fe-core/src/forms/…` and `@mms/fe-core/forms/…` |
| UXR-H7 | `mms-form-architecture.mdc` §1 | `FormTagsInput` cited as a chip control — **does not exist** | Replaced with `CategorySelector` |
| UXR-H8 | `mms-form-architecture` skill | `FormModalProps` at `apps/tenant-web/src/components/app/FormModal.tsx`; helper table at `@/lib/forms/*`; `Field` at `@/components/app/FormPrimitives` — all absent | `packages/fe-core/src/components/FormModal.tsx`; `@mms/fe-core/forms/*`; `@mms/fe-core/components/FormPrimitives` |
| UXR-H9 | `mms-module-page` example + reference | Sample passed `titleKey` to `ModulePageShell` (no such prop; `seoTitle`/`seoDescription` required), destructured `isTrash` from `useDirectoryTrashState` (**does not exist**), and read `canViewReports` from `useModulePermissions` (real field is `canReports`; the typo fails **open** because `useFilteredModuleTierTabs` defaults `undefined` to `true`) | Example and reference corrected; `canReports: canViewReports` alias, `viewingDeleted`, `seoTitle`/`seoDescription`, and `<string>` tab generic |
| UXR-H10 | `mms-module-page` reference | `pnpm --filter mms-frontend test …` — no such package | `--filter mms-tenant-web` |
| UXR-H11 | `mms-module-work` skill + ratchet reference | `ModuleUniversalBulkActionBar` again, and "6 invariant ratchets" while `check-work-directory.mjs` declares **8** | Real stack named; reference now documents all 8 (per-tab IO row, sized columns) |
| UXR-H12 | `mms-reports-export` skill | Example called `useModuleReportAggregatesQuery(...)` — no such hook | `useFinanceReportAggregates(...)`, matching the per-module hook convention |

## 5. Fixed findings — Medium

| ID | Artifact | Defect (before) | Fix / evidence |
|---|---|---|---|
| UXR-M1 | `mms-ui-ux-design.mdc` §2 | `text-4xs` claimed 10px, `text-3xs` 11px; theme sets **all three to 12px** (`tooling/tailwind-config/theme.css:53-58`, comment: sub-xs converge on the 12px floor for Arabic/Urdu) | Rule now says all three resolve to 12px; hierarchy via weight/tracking/colour |
| UXR-M2 | `mms-ui-ux-design.mdc` §2 | `color-mix(in srgb, var(--primary) 20%, transparent)` is invalid for a channel-only HSL variable | `hsl(var(--primary))` |
| UXR-M3 | `mms-ui-ux-design.mdc` §2 | `no oklch() outside the index.css theme map`; `index.css` has zero `oklch()` — the tokens live in `@mms/tailwind-config/theme.css` | Theme-map location corrected; print path corrected to `packages/fe-core/src/print/printTemplateStyles.ts` |
| UXR-M4 | `mms-ui-ux-design.mdc` §1, §6, §7 | `notify` at `lib/notify.ts` (tenant app has none), `entityRegistryTypes` at `@/components/common/…`, `ModuleWorkDirectoryShell` in consumer wiring — all absent | `@mms/fe-core` notify, `@mms/fe-core/components/entityRegistryTypes`, `ModuleScaffold`/`ModuleWorkDirectoryEmpty` |
| UXR-M5 | `mms-module-architecture.mdc` §1–§3 | Manifest glob `packages/contracts/src/*ModuleManifest.ts` matches nothing; `ContactsFilterMenuButton` absent; empty-state prop `emptyAction` absent | `**/*ModuleManifest.ts`; `ModuleFiltersMenuTrigger` + `ModuleFilterDropdown`; `ModuleWorkDirectoryEmpty` `firstRunAction` |
| UXR-M6 | `mms-form-architecture.mdc` §1 | `tall` documented as `max-h-[43.75rem]` (never used; `tall` = `h-modal-tall max-h-modal-tall`) and the arbitrary bracket is itself banned by §2 | Corrected to the real token classes |
| UXR-M7 | `mms-document-templates.mdc` §5 | `src/lib/templates` (absent) and `src/__tests__/documentTemplatesUseCases.test.ts` (moved) in verification | Split into `@mms/fe-core` template tests, `mms-tenant-web` i18n guard, `mms-api` route test, `@mms/mod-documents` use-case test |
| UXR-M8 | `mms-agent-universal.mdc`; `mms-completion-review.mdc` | A11y/touch-floor citations pointed at §8 (design intelligence) | §2/§3 citations |
| UXR-M9 | `mms-dry.mdc` §1 | `Modal.Header`/`Modal.Tabs`/`Modal.Footer`/`Modal.Error`, `Drawer.Header`/`Drawer.ArchiveBanner`/`Drawer.RestoreOrEditAction` — none exist | Real API: `Modal` props, `DrawerHeader`/`DrawerFooter`, `DetailDrawerShell` for entity drawers |
| UXR-M10 | `mms-ui-ux-design` skill | `apps/tenant-web/src/components/ui/formStyles.ts` — absent | `packages/ui/src/theme/formStyles.ts`; Persian font (Vazirmatn) added to the typography checklist |
| UXR-M11 | `mms-a11y-smoke` skill | axe spec at `tests/a11y-shell.spec.ts` (real: `tests/a11y/a11y-shell.spec.ts`); workflow scanned 375/1440 while the checklist says 375/768/1440 | Path fixed; viewports aligned |
| UXR-M12 | `mms-frontend` skill | `WarningCallout`, `DirectoryCard`, `DetailSheet` in the reuse list; `test:e2e tests/responsive-shell.spec.ts`; review reference used `apps/tenant-web/src/lib/queryClient|query/idbCachePersister|contexts/AuthContext` | Real components + `e2e/tests/responsive/…` + fe-core paths |
| UXR-M13 | `mms-settings-i18n` skill | `useTranslation` imported from `@/hooks/useTranslation` — absent | `@mms/fe-core/i18n`; `AppTranslationKey` from `@mms/contracts` |
| UXR-M14 | `mms-document-templates` skill | Finance template adapter and four print surfaces under `apps/tenant-web/...`; template tests under `src/lib/templates`; use-case test under `apps/api` | Moved to `packages/modules/{billing,examinations,hasanat}/…` and the four corrected test targets |
| UXR-M15 | `mms-module-setup` skill | `useModuleSetupSubTabs` at `apps/tenant-web/src/lib/setup/…` | `packages/fe-core/src/hooks/useModuleSetupSubTabs.ts` |
| UXR-M16 | `mms-notifications` skill | Notifications page/row under `apps/tenant-web/src/tenant/features/notifications/…` | `packages/modules/notifications/src/frontend/tenant/…` |
| UXR-M17 | `mms-ui-ux-design/references/bidi-tokens.md` | "Arabic / Persian" shared `--font-arabic`; theme has a separate `--font-persian` (Vazirmatn) and `DirectionProvider` selects it | Split Arabic / Persian / Urdu font stacks |
| UXR-M18 | `mms-ui-ux-design/references/modern-ui-ux-2026.md` | Modal/DetailDrawerShell paths under `apps/tenant-web/src/components/app/`; claim that axe scans only WCAG 2.1 | `packages/ui/src/modal/Modal.tsx`, `packages/fe-core/src/components/DetailDrawerShell.tsx`; tag list now includes `wcag22aa` (`e2e/helpers/a11y.ts:204`) |
| UXR-M19 | `mms-shared-ui` skill | Retired-façade paragraph still told authors to "provide backward-compatible, typed re-exports" | Contradiction removed; no new app-local shim |
| UXR-M20 | `mms-ui-ux-design.mdc` §2 | Token-exemption register omitted the 19 baselined hex files, e.g. `packages/contracts/src/branding/brandingColor*.ts` (WCAG contrast math) | Register now names the branding contrast utilities |
| UXR-M21 | `mms-i18n-completeness` skill | Told agents `check:i18n` "does not exit nonzero for missing translations" and "do not claim CI fails on missing translations" — the script **exits 1** (`scripts/i18n/check-translations.ts:145`) and CI runs it | Gate semantics corrected; BiDi citation changed from §2 to §3 |

## 6. Fixed findings — Low / hygiene

| ID | Artifact | Finding | Fix |
|---|---|---|---|
| UXR-L1 | `ui-ux-pro-max` skill | Re-authored the BiDi mapping (the exact duplication `mms-ui-ux-design` skill warns "drifted the last time") | Replaced with a pointer to `mms-ui-ux-design.md` §3 |
| UXR-L2 | `mms-module-page` example | Unused `lazy` import | Removed |
| UXR-L3 | `mms-module-work` reference | Ratchet #6 said `DirectoryCard`; the component is `DirectoryEntityCard` | Corrected + sections 7–8 added |
| UXR-L4 | `.cursor/rules/README.md` | Enforcement registry had no entry for exact UI/UX path resolution | Row added |

## 7. Cross-cutting findings and residual backlog

| ID | Sev | Finding | Status |
|---|---|---|---|
| UXR-X1 | High | `verify-rules-integrity.mjs` `pathExists()` falls back to a **basename** match, so directory drift passes silently. It masked every stale UI/UX path above. | **Fixed globally (2026-12-05 full review):** all 63 corpus-wide stale refs were remapped and `pathExists()` now requires an exact path. See `docs/agent-standards-review-2026-12-05.md`. |
| UXR-X2 | Medium | No gate verifies that a **component name** cited in a rule/skill exists or is exported. This is what let `WarningCallout`, `DetailSheet`, `DirectoryCard`, `EntityCardsGrid`, `ModuleUniversalBulkActionBar`, and `FormTagsInput` rot. | **Open:** recommended follow-up is a doc test over the sanctioned-primitives vocabulary reconciled with `packages/ui` + `packages/fe-core` exports. |
| UXR-X3 | Medium | `modern-web-guidance` is referenced as a workflow skill in four rules but is an **external CLI**, not a repo skill (`.agent/skills` has no such folder; the DSH catalog cannot resolve it). | **Partially fixed:** the UI/UX rule now says "CLI (`pnpx …`)". The same wording remains in `mms-core`/`mms-agent-universal`/`mms-performance`/`mms-form-architecture`; either vendor a wrapper skill or make the CLI framing consistent. |
| UXR-X4 | Low | Rule says "zero raw hex"; `check:code-norms` baselines **19** files (all branding/contrast utilities at present). | **Documented:** exemption register updated; the ratchet may only decrease. |
| UXR-X5 | Low | `ui-ux-pro-max` dataset counts (79 styles/50 active, 192 palettes, 74 pairings, 119 UX guidelines, 25 charts, 22 stacks) are accurate and all five scripts run. | Verified clean — no change. |
| UXR-X6 | Low | `mms-frontend` §2 and `mms-settings-i18n` still restate the BiDi class pairs. | Advisory; consider pointers in a later pass. |

## 8. Verification

Run from the repo root after `sync-all.sh`:

| Check | Command | Result |
|---|---|---|
| Standards corpus | `node scripts/verify-rules-integrity.mjs` | ✅ 51 skills, 24 rules; mirrors byte-identical |
| UI/UX exact paths | strict audit of the 28 UI/UX artifacts | ✅ `STRICT MISMATCHES: 0` |
| Global path drift (residual) | same audit, whole corpus | ✅ 0 refs (fixed by the full-corpus review) |
| BiDi classes | `node .agent/skills/mms-ui-ux-design/scripts/check-bidi-classes.mjs` | ✅ 762 files, 0 physical-direction classes |
| Shared UI governance | `node .agent/skills/mms-shared-ui/scripts/check-shared-ui.mjs` | ✅ 0 duplicates/orphans, platform 100% direct |
| Code norms | `node scripts/check-code-norms.mjs` | ✅ all ratchets held (5,402 files) |
| Design data | `python3 .agent/skills/ui-ux-pro-max/scripts/validate_data.py` | ✅ 12 domain files, 22 stack files, reasoning CSV |
| Whitespace | `git diff --check` | ✅ clean |

**Not run:** application typecheck/Vitest/Playwright. This change edits standards, mirrors, and one verifier script only; no application code, schema, or token value changed. The two skill code samples were corrected against the real prop/hook signatures (`ModuleScaffold.tsx`, `usePermissions.ts`, `useDirectoryTrashState.ts`, `usePersistedTabState.ts`, `FormModal.tsx`), but the verifier does not typecheck examples — they remain illustrative, not compiled fixtures (advisory, as the skill itself states).

## 9. Files changed

- **Rules (canonical, 8):** `mms-ui-ux-design.mdc`, `mms-shared-ui.mdc`, `mms-form-architecture.mdc`, `mms-module-architecture.mdc`, `mms-agent-universal.mdc`, `mms-completion-review.mdc`, `mms-document-templates.mdc`, `mms-dry.mdc`.
- **Skills (canonical, 14):** `mms-ui-ux-design`, `ui-ux-pro-max`, `mms-shared-ui`, `mms-a11y-smoke`, `mms-form-architecture`, `mms-module-page`, `mms-module-work`, `mms-module-setup`, `mms-settings-i18n`, `mms-frontend`, `mms-reports-export`, `mms-document-templates`, `mms-notifications`, `mms-i18n-completeness`.
- **Aux (6):** `references/{bidi-tokens,modern-ui-ux-2026}.md`, `references/form-collection-patterns.md`, `references/frontend-review.md`, `references/work-directory-ratchets.md`, `references/module-manifest-and-routing.md`, `examples/TemplateModulePage.tsx`.
- **Index/gate:** `.cursor/rules/README.md` (enforcement row), `scripts/verify-rules-integrity.mjs` (exact UI/UX path mode), this report, `docs/README.md`.
- **Generated:** all four mirrors (`.agent`, `.cursor/skills`, `.claude`, `.dsh`) regenerated by `bash .agent/scripts/sync-all.sh`.

## 10. Notes for the next reviewer

1. Start with `node scripts/verify-rules-integrity.mjs`; it now enforces exact paths corpus-wide and the UI/UX vocabulary gate.
2. When renaming any primitive, grep the rule bodies and skill examples, not just code — the new vocabulary gate catches §1 primitives, but other cited names are still prose.
3. The `ui-ux-pro-max` search scripts are runnable offline; use `validate_data.py` after editing its datasets.
4. Keep `last-verified` honest when touching a skill; the verifier only warns after 180 days.

## 11. Enhancements (2026-12-05, improvement pass)

Beyond drift fixes, the UI/UX corpus gained machine enforcement and sharper routing:

| # | Enhancement | Evidence |
|---|---|---|
| E-1 | **Sanctioned-primitives vocabulary gate** — the components named in `mms-ui-ux-design.mdc` §1 and `mms-module-architecture.mdc` §0/§3 are extracted (53 tokens) and checked against the exported symbols in the UI trees; a rename that skips the rule now fails `verify-rules-integrity.mjs`. | `✅ UI/UX sanctioned-primitives vocabulary resolves (53 tokens)` |
| E-2 | **Sharper skill triggers** — `mms-ui-ux-design` now signals tokens/BiDi/responsive/layout (not just "Master Module Scaffold"); `mms-frontend` is scoped to the app shell/apiClient/routing/harness and points module-page/shared-primitive work away. | descriptions verified by the `Use when`/`Do NOT use` verifier |
| E-3 | **Verification standards (§9) enriched** — production CLS sampler (`webVitals.ts`), opt-in visual baselines, and the vocabulary gate are now named so "verify UI" has concrete, runnable steps. | `mms-ui-ux-design.mdc` §9 |
| E-4 | **Enforcement registry** gained the vocabulary-gate row; the 15 UI/UX skills' `last-verified` bumped to 2026-12-05. | `.cursor/rules/README.md`; skill frontmatter |
