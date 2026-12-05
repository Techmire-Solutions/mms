# Agent Standards Review — 2026-12-05 (All Rules & Skills)

**Status:** complete — all 24 rules and 51 skills reviewed; confirmed High/Medium defects fixed in the canonical sources; mirrors regenerated; gates green. Residual, unverifiable, and advisory items are listed in §6.

**Scope:** 24 rules (`.cursor/rules/*.mdc`, 1,325 lines), 51 skills (`.agent/skills/*/SKILL.md`, 4,051 lines), and every reference/example/script they name. Workflows, commands, and hooks were reviewed only where a rule/skill cited them; they are not separately audited here.

**Relationship to the UI/UX review:** `docs/ui-ux-rules-skills-review-2026-12-05.md` covered 13 rules and 15 skills first. This review covers the remaining 11 rules and 36 skills, re-checks the whole corpus for cross-cutting defects, and closes that report's residual path backlog.

## 1. Verdict

| Dimension | Grade | Evidence |
|---|---|---|
| Structure, mirrors, trigger design | **A** | 51 skills / 24 rules, byte-identical `.agent`/`.claude`/`.cursor`/`.dsh` mirrors; every description has `Use when…` + `Do NOT use for…` |
| Factual accuracy before this review | **D** | ~64 skill defects (four independent audits) + 16 rule/index defects + 63 stale paths; several samples could not compile and several commands could not run |
| Factual accuracy after remediation | **A−** | every cited repo path resolves exactly; queue names, cookie names, websocket frames, DTO shapes, status enums, and test commands re-derived from source |
| Enforcement | **B+** | BiDi, shared-UI, code-norms, forms, work-directory, i18n and axe are real gates; the verifier's path check is now exact; component *names* still have no gate |
| Trigger collisions | **A−** | pairwise description similarity over all 51 skills: one pair at 19% (`mms-contacts` / `mms-faculty-domain`, distinct domains), no material collision |
| Context economy / duplication | **B** | one BiDi table collapsed to a pointer; a few blocks still restate owned norms (advisory) |

**Root cause:** the module-extraction commits (#457–#473) moved pages, routes, repositories, and tests from `apps/*` into `packages/modules/*`, but the standards corpus was not updated. The verifier could not see it because `pathExists()` fell back to a **basename** match — `apps/tenant-web/.../DataTable.tsx` passed if any `DataTable.tsx` existed anywhere. The same drift affected queue names, cookie names, audit columns, envelope shapes, and status enums that were written from memory rather than read from source.

## 2. Automated findings

| # | Check | Before | Fix |
|---|---|---|---|
| A1 | Repo-anchored paths in rules/skills | **63 stale refs in 21 files** (module moves, `apps/frontend`, root `scripts/`, test moves) | All remapped to the real locations; `pathExists()` now requires an exact path (basename fallback removed) |
| A2 | `@/...` alias references | 5 unresolved (`@/lib/ws`, `@/components/common/data-table`, `@/components/common/entityDescriptorFromFieldConfig`, `@/lib/reports`, `@/components/app/DetailDrawerArchiveChrome`) | Corrected to `@/lib/tenantWebSocket`, `@mms/fe-core/components/data-table`, `@mms/fe-core/lib/entityDescriptorFromFieldConfig`, the analytics `reportMetadata.ts`, `@mms/fe-core/components/DetailDrawerArchiveChrome` |
| A3 | Commands with package-relative paths | 7 `--filter <pkg> test apps/...|packages/...` commands could not match a test file; `mms-frontend` package filter does not exist | Converted to package-relative paths/module filters (`@mms/mod-*`, `mms-tenant-web`, `mms-platform-web`) |
| A4 | Nonexistent symbols in prose/samples | `WarningCallout`, `DetailSheet`, `DirectoryCard`, `EntityCardsGrid`, `EntityCardFooterActions`, `EntityCardMetadata`, `ModuleUniversalBulkActionBar`, `ContactsFilterMenuButton`, `FormTagsInput`, `ModuleWorkDirectoryShell`, `broadcastToTenant`, `runAuditVerificationJob`, `TenantWebSocketManager`, `QUEUE_SETTINGS` (as a queue), `mms_tenant_session`/`mms_platform_session` | Replaced with the real component/symbol names verified against `packages/ui`, `packages/fe-core`, and module sources |
| A5 | Work-directory ratchet count | "6 invariant ratchets" in 3 places | `scripts/check-work-directory.mjs` declares **8**; corrected in the rule, skill, and both references |
| A6 | Citation topic mismatch | `mms-agent-universal` cited §8 for a11y/touch floor; README cited §2 for RBAC and realtime; `mms-ci-ratchets` cited data-layer §4 for migrations | Corrected to §2/§3, §3, §3/§5, §7 |
| A7 | CI DAG description | Rule described "three parallel quality jobs" and omitted `ratchets`, `sensitive-file-guard`, `test-modules`, `test-backend-coverage`, `test-backend-rls` | Rewritten against `ci.yml` and `ci-gate.needs` |
| A8 | Version claim | Playwright "1.64" (manifest `^1.65.2`) | 1.65 |
| A9 | Trigger collisions | Pairwise Jaccard over 51 descriptions | No material overlap; boundaries enforced by the verifier |
| A10 | Stale path gate | Basename fallback masked directory drift | Exact-path check now runs for **every** rule and skill (not just UI/UX) |

## 3. Independent skill audits (64 confirmed defects)

Four read-only fact-check passes covered the 36 non-UI skills, cross-checked each against its owning rule and source. Representative findings (all fixed):

### 3.1 Ops, CI, testing, and standards (15)

| ID | Sev | Artifact | Defect | Fix |
|---|---|---|---|---|
| OPS-1 | High | `mms-queue-ops` | `QUEUE_SETTINGS` listed as a queue (`bull:settings-jobs`) — it is the concurrency map; five real queues omitted | Real queue names + `QUEUE_SETTINGS` described as the settings map |
| OPS-2 | High | `mms-error-triage` | `correlation_id` claimed to equal `x-request-id`; SQL selected nonexistent `event_type/entity_type/user_id/timestamp` | traceparent correlation; real audit columns (`action_type`, `table_name`, `record_id`, `real_user_id`, `transaction_timestamp`) |
| OPS-3 | High | `mms-ops-deploy` | Releases/symlink/`pm2 reload mmsv2` flow; `127.0.0.1` bind; `mmsv2.conf`; "only workflow_dispatch rebuilds" | In-place extraction + `.deploy-releases` + `pm2 startOrReload`; default `HOST=0.0.0.0`; `000-mmsv2.conf`; only `allow_unverified` rebuilds |
| OPS-4 | Medium | `mms-linux-compatibility` | Claimed scan coverage of `.github/workflows` and `e2e/`; `deploy-user` not in any script; write containment missed `.logs`/`.deploy-releases` | Scope corrected; non-root service account; rule write containment updated |
| OPS-5 | Medium | `mms-testing-e2e` | Storage-state/auth-setup-project claim, wrong cookie names | Real API-login bootstrap (`tenantBootstrap.ts`), `mms_access`/`mms_platform_access`, real Playwright projects |
| OPS-6 | Medium | `mms-ci-ratchets` | 6 ratchets; migrations cited at data-layer §4 | 8 ratchets; §7 |
| OPS-7 | Medium | `mms-dev-setup` | Migration path omitted `packages/db/` | `packages/db/migrations_drizzle/...` |
| OPS-8 | Medium | `mms-agent-standards` | CI drift command omitted `.dsh AGENTS.md` | Matches `ci.yml` |

### 3.2 Backend, data, security (15)

| ID | Sev | Artifact | Defect | Fix |
|---|---|---|---|---|
| BE-1 | High | `mms-backend-api` example | `registerStandardTenantRoutes` sample used nonexistent options (`resourceName`, `readPermission`, `listFn`, ctx-based use-cases) | Rebuilt against the real `StandardTenantRoutesOptions` contract |
| BE-2 | High | `mms-query-factories` reference | `apiClient.get/put` object and `@/components/ui/notify` — neither exists | `apiJson` + `@mms/fe-core` notify |
| BE-3 | High | `mms-schema-migrate` | "Every tenant table requires `tenantId`" — existing tables use `workspace_subdomain`; never both | One-key rule restated |
| BE-4 | Medium | `mms-schema-migrate` | `platform_superadmin_policy` does not exist | Removed |
| BE-5 | Medium | `mms-schema-migrate` guide | `students (tenant_id, gr_number)` — column absent | `workspace_subdomain` |
| BE-6 | Medium | `mms-audit-trail` | Wrong canonicalizer/writer/verifier paths; partition DDL diverged from `0102`/`0235` | Pointers corrected; SQL regenerated from the deployed migrations |
| BE-7 | Medium | `mms-db-performance` | Nonexistent index script; Category A/B/C mislabeled; autovacuum named a phantom table | `index:concurrent`; A/B/C aligned with the rule; `message_logs` + `attendance` |
| BE-8 | Medium | `mms-backend-security` | Module test filtered from `apps/api`; unconditional CSRF header claim; `requireAdmin` | Module filter; conditional same-origin + double-submit + PATCH; real helpers |
| BE-9 | Medium | `mms-shared-package` | Missing `./routing` subpath | Added |
| BE-10 | Medium | `mms-soft-delete` | Verification script claim overstated (11 entity files, not all tenant tables) | Claim narrowed |

### 3.3 Domain skills (19)

| ID | Sev | Artifact | Defect | Fix |
|---|---|---|---|---|
| DOM-1 | High | `mms-platform-console` | Wrong cookies, `workspaces:read` permission key, `permissions.includes`, `usePlatformAuth().can` | `mms_access`/`mms_platform_access`, `"workspaces"`, `platformUserCan`, `usePlatformPermissions` |
| DOM-2 | High | `mms-student-lifecycle` | Enrollment/student status enums invented; Hasanat described as merit/demerit ledger | Real 9 enrollment + 5 student statuses; distribution/redemption lifecycle |
| DOM-3 | Medium | `mms-messaging` | `MessagingRecipient` type, `routes/tenant/messaging.ts`, token-set path | `StandardMessagingRecipient`/`MessagingRecipientDto`, module paths, `messagingPersonalizeUtils.ts` |
| DOM-4 | Medium | `mms-contacts` | Cited a nonexistent "Person Modules" section; implied `faculty.contact_id` | `mms-migration-status.md` + `faculty_employments.contactId` |
| DOM-5 | Medium | `mms-user-management` | RBAC cited §2; roles list invented (`viewer`) | §3; real default roles |
| DOM-6 | Medium | `mms-data-import` | ">50 rows" threshold does not exist | All imports queued; 500/10,000 row caps |
| DOM-7 | Medium | `mms-finance-accounting` | `db/repositories/...` paths and `@mms/contracts` test commands | Module repository paths + `@mms/mod-accounting` commands |
| DOM-8 | Medium | `mms-platform-console` matrix | 5 permission keys; wrong import/branch | 7 keys; `platformUserCan`/preHandler |

### 3.4 Features, jobs, release, migration (15)

| ID | Sev | Artifact | Defect | Fix |
|---|---|---|---|---|
| FEA-1 | High | `mms-realtime-events` | `broadcastToTenant`, `type: database_update/job_progress/notification` frames | `broadcastTenantUpdate` + `{event, type, key}` / job frames |
| FEA-2 | High | `mms-backup-restore` | Invented envelope (`mms-backup-envelope-v1`, nested KDF/cipher) and raw audit INSERT | Real flat envelope + `recordModernAuditEvent` |
| FEA-3 | High | `mms-backup-restore` | Server-side "safety backup" and four gates described in the wrong layer | Browser download + client parse/decrypt + server lock |
| FEA-4 | Medium | `mms-background-jobs` | `bull:mms-jobs:*`, `pdf-render` job, nonexistent audit worker | Real queue keys + `startAuditVerificationScheduler` |
| FEA-5 | Medium | `mms-migration-fixes` | P1–P7 claim vs a bullet register; "Recently resolved" section absent; stale `ai.ts` role gate | Register treated as SSOT; section removed; resolved claim dropped |
| FEA-6 | Medium | `mms-release-versioning` | Told agents to edit the generated `.agent/rules` mirror | Canonical `.cursor/rules/*.mdc` + sync |
| FEA-7 | Medium | `mms-vuln-response` | `pnpm.overrides` in `pnpm-workspace.yaml` | `overrides:` |
| FEA-8 | Medium | `mms-seed-fixtures` | `auth`, `tenant_workspaces`, `courses`, `departments` tables | `workspaces`, `auth_artifacts`, `faculty_departments` |
| FEA-9 | Medium | `mms-dependencies` | Playwright 1.64 | 1.65 |

## 4. Rule and index findings (16)

| ID | Artifact | Defect | Fix |
|---|---|---|---|
| R-1 | `mms-structure-naming` §1 | `apps/platform-web` omitted from topology | Added |
| R-2 | `mms-structure-naming` §1 | Document-template hooks at nonexistent `@/lib/templates/`; DataTable/Work tier claimed in `@/components/common/`; `reports` component lib gone | `packages/fe-core/src/documentTemplates/`, `packages/fe-core/src/components/`, list corrected |
| R-3 | `mms-testing-observability` §2 | Test layout omitted module packages; E2E path was a placeholder that also broke the exact-path gate | Module/app/E2E suites corrected |
| R-4 | `mms-api-interface` §1 | `@/lib/ws` | `@/lib/tenantWebSocket` |
| R-5 | `mms-dry` §1 | `@/components/common/data-table` | `@mms/fe-core/components/data-table` |
| R-6 | `mms-fields` §7 | `@/components/common/entityDescriptorFromFieldConfig` | `@mms/fe-core/lib/entityDescriptorFromFieldConfig` |
| R-7 | `mms-ops-infrastructure` §3–§5 | Write containment, audit scheduler, CI DAG | Corrected (see OPS-3/OPS-4/A7) |
| R-8 | `.cursor/rules/README.md` | `DetailSheet`, `mms-frontend` filter, old `apps/frontend`/`apps/api` test paths, two misattributed sections | Corrected |
| R-9 | `mms-module-architecture` | `ModuleUniversalBulkActionBar`, `ContactsFilterMenuButton`, `emptyAction`, `WarningCallout`, `DetailSheet` | Corrected (UI/UX pass + this one) |

## 5. Verification

Run from the repository root after `sync-all.sh`:

| Check | Command | Result |
|---|---|---|
| Standards corpus | `node scripts/verify-rules-integrity.mjs` | ✅ 51 skills, 24 rules; mirrors byte-identical |
| Exact paths | strict audit of every rule/skill backticked path | ✅ `0` stale refs |
| Aliases | `@/...` audit over all rules/skills | ✅ `0` unresolved |
| Commands | `--filter` targets + `pnpm <script>` audit | ✅ no unknown targets/scripts |
| BiDi | `node .agent/skills/mms-ui-ux-design/scripts/check-bidi-classes.mjs` | ✅ 762 files, 0 violations |
| Shared UI | `node .agent/skills/mms-shared-ui/scripts/check-shared-ui.mjs` | ✅ 0 duplicates/orphans |
| Code norms | `node scripts/check-code-norms.mjs` | ✅ all ratchets held (5,402 files) |
| Docs | `pnpm run check:docs` / `check:docs-paths` | ✅ all ratchets held |
| Design data | `python3 .agent/skills/ui-ux-pro-max/scripts/validate_data.py` | ✅ 12 domains, 22 stacks |
| Mirror idempotence | two consecutive `sync-all.sh` runs | ✅ identical diff |
| Trigger collisions | pairwise Jaccard over 51 descriptions | ✅ one 19% pair, no material overlap |

**Not run:** application typecheck/Vitest/Playwright and live DB/auth/VPS checks. The change set is standards + one verifier script; no application code, schema, or token values changed. Samples were corrected against real signatures, but the verifier does not compile examples.

## 6. Residual backlog

| ID | Sev | Item | Status |
|---|---|---|---|
| RES-1 | High | No gate verifies that a **component/symbol name** cited in a rule/skill exists or is exported. This is what let the 14 dead names above rot. | **Open** — recommend a doc test reconciled with `packages/ui` + `packages/fe-core` exports |
| RES-2 | Medium | `modern-web-guidance` is an external CLI, but three rules still list it in a "Workflow skills" line as if it were a repo skill. | **Open** — align wording or vendor a wrapper skill |
| RES-3 | Low | ~30 skills carry `last-verified: 2026-10-16` (or earlier); the verifier only warns after 180 days. | Advisory; refresh when next touched |
| RES-4 | Low | `mms-migration-fixes` still labels its P1 section "resolved" while the rule's open-gap register lists broader gaps. | Advisory; one register should win |
| RES-5 | Low | Examples/references are not compiled by CI; a future API change can silently stale a sample (fixed ones now match source). | Advisory; consider a compile check for `examples/*.ts(x)` |
| RES-6 | Low | `mms-frontend` and `mms-settings-i18n` still restate BiDi class pairs; `mms-ui-ux-design` owns the mapping. | Advisory pointer cleanup |
| RES-7 | — | Runtime-only claims (VPS users/paths, live RLS, refresh-token rotation, BullMQ prefix, production `HOST`, DB plan/bloat) were not executed. | UNVERIFIABLE in this environment; stated as such in the audits |

## 7. Files changed

- **Rules (canonical, 14):** `mms-ui-ux-design`, `mms-shared-ui`, `mms-form-architecture`, `mms-module-architecture`, `mms-agent-universal`, `mms-completion-review`, `mms-document-templates`, `mms-dry`, `mms-api-interface`, `mms-fields`, `mms-structure-naming`, `mms-testing-observability`, `mms-ops-infrastructure`, `mms-dependencies`.
- **Skills:** the UI/UX set (15) plus `mms-backend-api`, `mms-query-factories`, `mms-schema-migrate`, `mms-audit-trail`, `mms-db-performance`, `mms-backend-security`, `mms-shared-package`, `mms-soft-delete`, `mms-queue-ops`, `mms-error-triage`, `mms-ops-deploy`, `mms-linux-compatibility`, `mms-ci-ratchets`, `mms-testing-e2e`, `mms-dev-setup`, `mms-agent-standards`, `mms-realtime-events`, `mms-backup-restore`, `mms-background-jobs`, `mms-migration-fixes`, `mms-vuln-response`, `mms-seed-fixtures`, `mms-release-versioning`, `mms-platform-console`, `mms-student-lifecycle`, `mms-user-management`, `mms-data-import`, `mms-messaging`, `mms-contacts`, `mms-finance-accounting`, `mms-i18n-completeness`, `mms-code-review`, `mms-module-work`.
- **Aux:** 20+ references/examples, including the backend route template, query-factory cache policy, audit partition DDL, realtime pipeline, backup envelope, platform permission matrix, work ratchet guide, and the two testing examples.
- **Indexes/gates:** `.cursor/rules/README.md`, `scripts/verify-rules-integrity.mjs`, `docs/README.md`, this report, and the UI/UX report's residual status.
- **Generated:** all four mirrors (`.agent`, `.cursor/skills`, `.claude`, `.dsh`) regenerated by `bash .agent/scripts/sync-all.sh`.

## 8. Notes for the next reviewer

1. Start with `node scripts/verify-rules-integrity.mjs`; it now rejects every stale path, not just missing basenames.
2. When renaming a component, queue, cookie, table, or DTO, grep **rules and skills** — prose is not compiled.
3. Duplicated facts are the main decay mode: a queue name in a skill *and* a cheatsheet, a cookie in a skill *and* a rule, a ratchet count in four places. Prefer one owner and pointers.
4. Treat generated `.agent/rules` / `.claude` / `.dsh` as read-only; edit `.cursor/rules/*.mdc` and `.agent/skills`, then sync.
