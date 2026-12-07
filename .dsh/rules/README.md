# MMS Cursor Rules

Project rules for the Madrasa Management System. Cursor loads `.mdc` files from this directory automatically.

**Architecture rules:** `mms-module-architecture.mdc`, `mms-ops-infrastructure.mdc`, `mms-ui-ux-design.mdc`, `mms-data-layer.mdc`.

## Always Applied (3)

| Rule | Purpose |
|------|---------|
| `mms-core.mdc` | Stack, boundaries, ownership matrix, edit discipline |
| `mms-completion-review.mdc` | Mandatory self-review + adversarial audit before marking work done |
| `mms-pr-ci-watch.mdc` | Watch PR CI checks, resolve merge conflicts, fix failures, and re-push until green |

## Scoped Rules (22)

### Agent Cognition & Review (On-Demand)

| Rule | Focus / Topic |
|------|---------------|
| `mms-agent-universal.mdc` | Universal agent cognition, output economy, security, TS/git standards |

### Architecture & Platform Standards

| Rule | Focus / Topic |
|------|---------------|
| `mms-dry.mdc` | DRY — single source of truth, extraction thresholds, `@mms/contracts` exports |
| `mms-structure-naming.mdc` | Monorepo layout, colocation, **file-size cap (300 lines hard)**, Title Case on save, naming |
| `mms-dependencies.mdc` | Latest stable Node, pnpm, and workspace dependency upgrades |
| `mms-ops-infrastructure.mdc` | Local dev setup, environment variables, Docker backend ports, health endpoints, Linux compatibility, and CI orchestration |
| `mms-performance.mdc` | Performance & resource efficiency (DB, streaming, Redis caching, bundle, virtualization) |
| `mms-migration-status.mdc` | Residual open debt register (full gaps → `mms-migration-fixes` skill; closed milestones → `docs/migration-milestones.md`) |

### Backend, Data & Security

| Rule | Focus / Topic |
|------|---------------|
| `mms-data-layer.mdc` | PostgreSQL, Drizzle schema, migrations, database transactions, TanStack Query policy |
| `mms-api-interface.mdc` | apiClient, Fastify routes, error taxonomy, HTTP pagination, bulk PUT upsert |
| `mms-auth-security.mdc` | Auth, users, JWT session shapes, RBAC permissions, multi-tenant isolation, cookie policies, rate limits |

### Frontend Architecture & UI/UX

| Rule | Focus / Topic |
|------|---------------|
| `mms-shared-ui.mdc` | @mms/ui SSOT, zero cross-console duplicates, pre-deletion gates, orphaned import detection |
| `mms-ui-ux-design.mdc` | UI primitives, design tokens, tabs, notifications, a11y (RTL / WCAG), and **§4 responsiveness** (FormModal chrome → `mms-form-architecture.mdc`) |
| `mms-document-templates.mdc` | Printable document-template engine: server-authoritative layouts, CAS/409 conflict UX, one editor/renderer/print path, localized field/preset catalogs |
| `mms-module-architecture.mdc` | Universal module manifest schemas, **§0 surface triad** (directory / DetailDrawerShell / FormModal), three-tier tab layout, Work/Reports/Setup scopes, soft-delete, **gold-standard parity (§7)**, background jobs |
| `mms-form-architecture.mdc` | Static FormModal forms, **control decision table**, collection chrome (`FormCollectionShell` / `FormListFieldCard` / `FormCardTypeSelect`), draft lifecycle (identity reset, dirty guard, guarded submit, server-error mapping), write Zod `.strict()`, React 19 defaults, decimal-as-string, local multipart uploads, and the **form inventory/lifecycle ratchet** (`/form-audit`) |
| `mms-hooks.mdc` | Custom React hooks (Query recipes, page controllers / action handlers, Work layout) |
| `mms-fields.mdc` | Field and tab registry, system vs custom fields, tab enablement SSOT |
| `mms-settings-i18n.mdc` | Settings hierarchy, preview, navigation, translations, `formatDate` / `formatMoney` |

### Cross-Cutting Features & Testing

| Rule | Focus / Topic |
|------|---------------|
| `mms-messaging.mdc` | SMS/WhatsApp campaigns, `MessageComposer`, templates, and message-log soft-archive semantics |
| `mms-reports.mdc` | Analytics implementation & exports, KPI SSOT, `ExportToolbar`, saved reports |
| `mms-tdd.mdc` | Test-first delivery for backend domain layers, shared helpers, tenant hooks, and bug fixes (advisory pairing check) |
| `mms-testing-observability.mdc` | Vitest, API tests, logging, ErrorBoundary, Sentry, request-id |

## Ownership matrix (topic → owner rule → workflow skill)

Single prose owner per topic. A duplicate essay elsewhere must be a short pointer —
`mms-agent-universal.mdc` makes that a banned operation, and the skills/scripts
in the enforcement registry below are how the norm is actually held.

| Topic | Owner rule | Workflow skill |
|---|---|---|
| Agent cognition, output economy, TS/git discipline | `mms-agent-universal.mdc` | `antigravity-workspace` |
| Stack, boundaries, layering, ownership | `mms-core.mdc` | `mms-dev-setup` |
| Post-edit verification | `mms-completion-review.mdc` | `mms-code-review` |
| Test-first delivery, Red evidence | `mms-tdd.mdc` | `mms-testing-e2e` · `mms-code-review` |
| Dependencies, engines, catalogs | `mms-dependencies.mdc` | `mms-dependency-upgrade` · `mms-vuln-response` |
| File structure, naming, size bands | `mms-structure-naming.mdc` | `mms-frontend` · `mms-shared-package` · `mms-shared-ui` |
| DRY, extraction, `@mms/contracts` boundaries | `mms-dry.mdc` | `mms-shared-package` · `mms-shared-ui` |
| Shared UI components & cross-console governance | `mms-shared-ui.mdc` (norm SSOT) · `mms-dry.mdc` §1,§4 · `mms-ui-ux-design.mdc` §1 | `mms-shared-ui` |
| Auth, sessions, CSRF, RBAC, tenant isolation | `mms-auth-security.mdc` | `mms-backend-security` |
| REST contracts, errors, pagination, bulk PUT | `mms-api-interface.mdc` | `mms-backend-api` · `mms-frontend` |
| PostgreSQL, Drizzle, RLS, migrations, Query policy | `mms-data-layer.mdc` | `mms-schema-migrate` · `mms-query-factories` · `mms-db-performance` |
| Soft-delete lifecycle and index tiers | `mms-data-layer.mdc` §6 · `mms-module-architecture.mdc` | `mms-soft-delete` |
| Audit trail, tamper evidence, retention | `mms-data-layer.mdc` §5 | `mms-audit-trail` |
| Module pages, tiers, background jobs | `mms-module-architecture.mdc` | `mms-module-page` · `mms-background-jobs` · `mms-queue-ops` · `ui-ux-pro-max` |
| Page surface triad (directory / detail / write) | `mms-module-architecture.mdc` §0 | `mms-module-page` · `mms-module-work` · `mms-form-architecture` |
| Work directory, drawer, trash UX | `mms-module-architecture.mdc` | `mms-module-work` · `ui-ux-pro-max` |
| Setup tier, preferences, sub-tabs | `mms-module-architecture.mdc` | `mms-module-setup` |
| Field/tab registry and guards | `mms-fields.mdc` | `mms-fields-registry` |
| Forms, FormModal, write schemas, uploads | `mms-form-architecture.mdc` | `mms-form-architecture` · `ui-ux-pro-max` |
| Form collection rows / catalog quick-create chrome | `mms-form-architecture.mdc` §1, §3 | `mms-form-architecture` |
| Form inventory, draft lifecycle & form ratchet | `mms-form-architecture.mdc` §2, §8 | `mms-form-architecture` · `/form-audit` |
| Hooks, page controllers, facades | `mms-hooks.mdc` | `mms-query-factories` · `mms-frontend` |
| UI primitives, tokens, a11y, responsiveness | `mms-ui-ux-design.mdc` | `mms-ui-ux-design` · `ui-ux-pro-max` · `mms-a11y-smoke` |
| Document templates (editor, persistence/CAS, print) | `mms-document-templates.mdc` · `mms-data-layer.mdc` §4 · `mms-api-interface.mdc` §6 | `mms-document-templates` · `mms-frontend` · `mms-backend-api` |
| Settings, navigation, i18n keys | `mms-settings-i18n.mdc` | `mms-settings-i18n` · `mms-i18n-completeness` |
| Reports, analytics, exports | `mms-reports.mdc` | `mms-reports-export` · `ui-ux-pro-max` |
| Messaging campaigns and logs | `mms-messaging.mdc` | `mms-messaging` |
| Performance, caching, virtualization | `mms-performance.mdc` | `mms-db-performance` · `mms-frontend` |
| Testing, logging, telemetry, resilience | `mms-testing-observability.mdc` | `mms-testing-e2e` · `mms-error-triage` |
| Local CI before push | `mms-completion-review.mdc` | `mms-code-review` |
| Ops, ports, health, CI, deploy | `mms-ops-infrastructure.mdc` | `mms-ops-deploy` · `mms-incident-response` · `mms-linux-compatibility` |
| Open migration debt | `mms-migration-status.mdc` | `mms-migration-fixes` · `mms-release-versioning` |
| Finance / accounting / ledger | `mms-data-layer.mdc` · `mms-api-interface.mdc` | `mms-finance-accounting` |
| Platform Apex console & administration | `mms-core.mdc` · `mms-auth-security.mdc` | `mms-platform-console` |
| Faculty hierarchy & staff appointments | `mms-data-layer.mdc` §1 · `mms-structure-naming.mdc` | `mms-faculty-domain` |
| Academic operations & student lifecycle | `mms-module-architecture.mdc` | `mms-student-lifecycle` |
| Realtime WebSocket events & cache invalidation | `mms-api-interface.mdc` · `mms-performance.mdc` §3, §5 | `mms-realtime-events` |
| Custom CI ratchets & boundary diagnostics | `mms-completion-review.mdc` · `mms-agent-universal.mdc` | `mms-ci-ratchets` |
| Database seed fixtures & tenant resets | `mms-ops-infrastructure.mdc` · `mms-testing-observability.mdc` | `mms-seed-fixtures` |
| In-app notifications & alerts | `mms-ui-ux-design.mdc` §1 · `mms-api-interface.mdc` | `mms-notifications` · `mms-realtime-events` |
| Bulk CSV data import & onboarding | `mms-api-interface.mdc` §5 · `mms-data-layer.mdc` | `mms-data-import` · `mms-background-jobs` |
| Tenant user management & staff RBAC | `mms-auth-security.mdc` §3 · `mms-module-architecture.mdc` | `mms-user-management` · `mms-backend-security` |
| Request/response DTO parity & server-owned write fields | `mms-api-interface.mdc` §1, §4 · `mms-data-layer.mdc` §5 | `mms-shared-package` · `mms-backend-api` |
| Derived/system-managed projections (role tags, read-only fields) | `mms-data-layer.mdc` §9 · `mms-fields.mdc` §1 · `mms-api-interface.mdc` §1 | `mms-fields-registry` · `mms-backend-api` · `mms-faculty-domain` · `mms-student-lifecycle` |
| Cross-module read DTOs & field visibility | `mms-auth-security.mdc` §3 · `mms-fields.mdc` §4 | `mms-backend-security` · `mms-fields-registry` · `mms-messaging` |
| Upload/media lifecycle (paths, gates, unlink, sweep) | `mms-form-architecture.mdc` §6 · `mms-module-architecture.mdc` §5 | `mms-form-architecture` · `mms-background-jobs` |
| Derived-cache generation & invalidation | `mms-performance.mdc` §3 | `mms-backend-api` · `mms-db-performance` |
| Review remediation status & residuals | `mms-completion-review.mdc` §4 | `mms-code-review` |
| Queued/offline client storage scoping | `mms-data-layer.mdc` §3 · `mms-hooks.mdc` §6 | `mms-data-sync` · `mms-frontend` |
| Aggregate buckets & tenant timezone | `mms-data-layer.mdc` §8 · `mms-reports.mdc` §1 | `mms-db-performance` · `mms-reports-export` |
| Agent standards corpus (rules/skills/mirrors) | `mms-agent-universal.mdc` · `mms-core.mdc` | `mms-agent-standards` |
| Agent cognition, output economy, TS/git discipline | `mms-agent-universal.md` | `antigravity-workspace` |
| Stack, boundaries, layering, ownership | `mms-core.md` | `mms-dev-setup` |
| Post-edit verification | `mms-completion-review.md` | `mms-code-review` |
| Test-first delivery, Red evidence | `mms-tdd.md` | `mms-testing-e2e` · `mms-code-review` |
| Dependencies, engines, catalogs | `mms-dependencies.md` | `mms-dependency-upgrade` · `mms-vuln-response` |
| File structure, naming, size bands | `mms-structure-naming.md` | `mms-frontend` · `mms-shared-package` · `mms-shared-ui` |
| DRY, extraction, `@mms/contracts` boundaries | `mms-dry.md` | `mms-shared-package` · `mms-shared-ui` |
| Shared UI components & cross-console governance | `mms-shared-ui.md` (norm SSOT) · `mms-dry.md` §1,§4 · `mms-ui-ux-design.md` §1 | `mms-shared-ui` |
| Auth, sessions, CSRF, RBAC, tenant isolation | `mms-auth-security.md` | `mms-backend-security` |
| REST contracts, errors, pagination, bulk PUT | `mms-api-interface.md` | `mms-backend-api` · `mms-frontend` |
| PostgreSQL, Drizzle, RLS, migrations, Query policy | `mms-data-layer.md` | `mms-schema-migrate` · `mms-query-factories` · `mms-db-performance` |
| Soft-delete lifecycle and index tiers | `mms-data-layer.md` §6 · `mms-module-architecture.md` | `mms-soft-delete` |
| Audit trail, tamper evidence, retention | `mms-data-layer.md` §5 | `mms-audit-trail` |
| Module pages, tiers, background jobs | `mms-module-architecture.md` | `mms-module-page` · `mms-background-jobs` · `mms-queue-ops` · `ui-ux-pro-max` |
| Page surface triad (directory / detail / write) | `mms-module-architecture.md` §0 | `mms-module-page` · `mms-module-work` · `mms-form-architecture` |
| Work directory, drawer, trash UX | `mms-module-architecture.md` | `mms-module-work` · `ui-ux-pro-max` |
| Directory & catalog table header (one toolbar) | `mms-module-architecture.md` §2 | `mms-module-work` · `mms-module-setup` · `mms-shared-ui` |
| Setup tier, preferences, sub-tabs | `mms-module-architecture.md` | `mms-module-setup` |
| Field/tab registry and guards | `mms-fields.md` | `mms-fields-registry` |
| Forms, FormModal, write schemas, uploads | `mms-form-architecture.md` | `mms-form-architecture` · `ui-ux-pro-max` |
| Form collection rows / catalog quick-create chrome | `mms-form-architecture.md` §1, §3 | `mms-form-architecture` |
| Form inventory, draft lifecycle & form ratchet | `mms-form-architecture.md` §2, §8 | `mms-form-architecture` · `/form-audit` |
| Hooks, page controllers, facades | `mms-hooks.md` | `mms-query-factories` · `mms-frontend` |
| UI primitives, tokens, a11y, responsiveness | `mms-ui-ux-design.md` | `mms-ui-ux-design` · `ui-ux-pro-max` · `mms-a11y-smoke` |
| Document templates (editor, persistence/CAS, print) | `mms-document-templates.md` · `mms-data-layer.md` §4 · `mms-api-interface.md` §6 | `mms-document-templates` · `mms-frontend` · `mms-backend-api` |
| Settings, navigation, i18n keys | `mms-settings-i18n.md` | `mms-settings-i18n` · `mms-i18n-completeness` |
| Reports, analytics, exports | `mms-reports.md` | `mms-reports-export` · `ui-ux-pro-max` |
| Messaging campaigns and logs | `mms-messaging.md` | `mms-messaging` |
| Performance, caching, virtualization | `mms-performance.md` | `mms-db-performance` · `mms-frontend` |
| Testing, logging, telemetry, resilience | `mms-testing-observability.md` | `mms-testing-e2e` · `mms-error-triage` |
| Local CI before push | `mms-completion-review.md` | `mms-code-review` |
| Ops, ports, health, CI, deploy | `mms-ops-infrastructure.md` | `mms-ops-deploy` · `mms-incident-response` · `mms-linux-compatibility` |
| Open migration debt | `mms-migration-status.md` | `mms-migration-fixes` · `mms-release-versioning` |
| Finance / accounting / ledger | `mms-data-layer.md` · `mms-api-interface.md` | `mms-finance-accounting` |
| Platform Apex console & administration | `mms-core.md` · `mms-auth-security.md` | `mms-platform-console` |
| Faculty hierarchy & staff appointments | `mms-data-layer.md` §1 · `mms-structure-naming.md` | `mms-faculty-domain` |
| Academic operations & student lifecycle | `mms-module-architecture.md` | `mms-student-lifecycle` |
| Realtime WebSocket events & cache invalidation | `mms-api-interface.md` · `mms-performance.md` §3, §5 | `mms-realtime-events` |
| Custom CI ratchets & boundary diagnostics | `mms-completion-review.md` · `mms-agent-universal.md` | `mms-ci-ratchets` |
| Database seed fixtures & tenant resets | `mms-ops-infrastructure.md` · `mms-testing-observability.md` | `mms-seed-fixtures` |
| In-app notifications & alerts | `mms-ui-ux-design.md` §1 · `mms-api-interface.md` | `mms-notifications` · `mms-realtime-events` |
| Bulk CSV data import & onboarding | `mms-api-interface.md` §5 · `mms-data-layer.md` | `mms-data-import` · `mms-background-jobs` |
| Tenant user management & staff RBAC | `mms-auth-security.md` §3 · `mms-module-architecture.md` | `mms-user-management` · `mms-backend-security` |
| Request/response DTO parity & server-owned write fields | `mms-api-interface.md` §1, §4 · `mms-data-layer.md` §5 | `mms-shared-package` · `mms-backend-api` |
| Derived/system-managed projections (role tags, read-only fields) | `mms-data-layer.md` §9 · `mms-fields.md` §1 · `mms-api-interface.md` §1 | `mms-fields-registry` · `mms-backend-api` · `mms-faculty-domain` · `mms-student-lifecycle` |
| Cross-module read DTOs & field visibility | `mms-auth-security.md` §3 · `mms-fields.md` §4 | `mms-backend-security` · `mms-fields-registry` · `mms-messaging` |
| Upload/media lifecycle (paths, gates, unlink, sweep) | `mms-form-architecture.md` §6 · `mms-module-architecture.md` §5 | `mms-form-architecture` · `mms-background-jobs` |
| Derived-cache generation & invalidation | `mms-performance.md` §3 | `mms-backend-api` · `mms-db-performance` |
| Review remediation status & residuals | `mms-completion-review.md` §4 | `mms-code-review` |
| Queued/offline client storage scoping | `mms-data-layer.md` §3 · `mms-hooks.md` §6 | `mms-data-sync` · `mms-frontend` |
| Aggregate buckets & tenant timezone | `mms-data-layer.md` §8 · `mms-reports.md` §1 | `mms-db-performance` · `mms-reports-export` |
| Agent standards corpus (rules/skills/mirrors) | `mms-agent-universal.md` · `mms-core.md` | `mms-agent-standards` |

## Enforcement registry (norm → how it is actually held)

A norm is either **machine-enforced** or explicitly **advisory** (`mms-agent-universal.mdc`).
Update this table in the same change that adds or removes a check.

| Norm | Enforced by | Kind |
|---|---|---|
| Cross-feature import boundary | `mms-boundary/no-cross-feature-imports` (ESLint, error) | lint |
| Physical directional CSS classes | `mms-bidi/no-physical-directional-classes` (ESLint, error) | lint |
| Surface/token misuse | `no-restricted-syntax` selectors (ESLint, warn — advisory until promoted) | lint |
| `any` in app/shared source | `@typescript-eslint/no-explicit-any` (ESLint, error — test files exempt) + `pnpm run check:code-norms` ratchet | lint + ratchet |
| Raw hex colours / file-size bands | `pnpm run check:code-norms` ratchet | ratchet |
| Wildcard DB projections | `pnpm run check:db-projections` (CI) | ratchet |
| Write-blocking index in a migration | `pnpm run check:migration-indexes` (CI) | ratchet |
| Applied migrations are immutable (forward-only DDL — new files allowed, edits/deletes fail) | `pnpm run check:migrations-forward-only` (CI `typecheck-lint` `--base HEAD^1` + pre-PR gate) | ratchet |
| Backend route→use-case→repository boundary (no direct `db/repositories` / `drizzle-orm` import from `routes/**`, static **or** dynamic) | `pnpm run check:backend-boundaries` (CI `typecheck-lint` + pre-PR gate) | ratchet |
| Kernel services and use-cases reach storage through the typed seam (`apps/api/src/db/ports/**`) — zero direct `db/repositories`/`drizzle-orm` imports | `pnpm run check:backend-structure` (CI `ratchets` + pre-PR gate) | ratchet |
| Tenant route modules are folder-per-module (`routes/tenant/{module}/index.ts`, no top-level aggregator files) | `pnpm run check:backend-structure` (CI `ratchets` + pre-PR gate) | ratchet |
| Closed repository root set (only the declared top-level trees; `.gitignore`d scratch dirs forgiven) | `pnpm run check:topology` (`PROJECT_ROOTS`) | ratchet |
| Module audience directories exist for every declared `package.json#exports` audience | `pnpm run check:topology` | ratchet |
| Workspace `exports` contract — every target resolves, dist targets carry `types`, wildcards are extension-complete, source packages are `sideEffects: false`, dead keys only shrink via the register | `pnpm run check:module-exports` (CI + pre-PR gate) | ratchet |
| File-structure rule roots equal the topology gate's declared roots (`structure-roots` block) | `scripts/ci/structure-contract.test.mjs` (`pnpm run test:scripts`) | test |
| Local CI scope/buckets equal the workflow's `changes` filters (no duplicated globs) | `scripts/ci/ci-plan.mjs` + `pnpm run test:scripts` | test |
| Every CI validation step is reproducible locally or explicitly cloud-only | `scripts/ci/ci-parity.test.mjs` (`pnpm run test:scripts`) | test |
| Import path case matches the on-disk path (Linux portability) | `pnpm run check:path-case` (CI `ratchets` + pre-PR gate) | ratchet |
| Canonical date/month schemas have a single definition (`isoDateSchema` / `monthKeySchema` / `billingPeriodSchema`; no re-declared canonical schema) | SSOT idiom guard inside `.agent/skills/mms-shared-package/scripts/check-shared-exports.sh`, via `pnpm run check:shared-purity` | ratchet |
| Bundle budget | `pnpm run check:bundle` (CI, build-dist job) | ratchet |
| i18n completeness across en/ar/ur/fa | `pnpm run check:i18n` (CI + pre-PR gate) — exits non-zero on any key missing or falling back to English | ratchet |
| Legacy document-template persistence (`db.ts` / `saveObject` for layouts) | `pnpm run check:frontend-structure` (norm 6) | ratchet |
| Template field/preset label coverage | `apps/tenant-web/src/tenant/features/templateFieldI18n.test.ts` + `pnpm run check:i18n` | test + ratchet |
| Dependency advisories | `pnpm audit --audit-level=high` + dependency-review (CI) | CI |
| Secrets in history | gitleaks (CI, full history) | CI |
| Sensitive filenames never committed, at any path depth (`.env`, private keys, service-account JSON) | `sensitive-file-guard` CI job (`node scripts/check-staged-secrets.mjs --tracked`) | CI |
| Workflow security (SHA pinning, no credential persistence, no template injection, gated triggers) | `workflow-lint` job: actionlint + zizmor `min-severity: medium` (CI) | CI |
| Deployed bytes match CI's build of the commit | `actions/attest-build-provenance` in CI + `gh attestation verify` in `deploy.yml` | CI |
| Rule/skill/command/agent/mirror integrity (incl. `.agent/workflows` ↔ `.cursor/commands` ↔ `.claude/commands` ↔ `.claude/agents` parity) | `node scripts/verify-rules-integrity.mjs` + sync drift diff (CI) | CI |
| Rule-cited `pnpm` scripts exist in a workspace `package.json` | `node scripts/verify-rules-integrity.mjs` (CI + pre-PR gate) | CI |
| Rule-cited version ranges resolve to a manifest (catalog / `package.json` / `engines` / `packageManager`) | `node scripts/verify-rules-integrity.mjs` (CI + pre-PR gate) | CI |
| Rule/skill inventory claims in prose match frontmatter + disk (`Always-on rules (N)`, `rules: X always-on + Y scoped`, `Scoped (N rules, M total)`, `all N descriptions`, `.dsh/AGENTS.md`) | `node scripts/verify-rules-integrity.mjs` (CI + pre-PR gate) | CI |
| DeepSeek Harness mirror is generated and byte-identical (`.dsh/rules` ↔ `.agent/rules`, `.dsh/skills` ↔ `.agent/skills`, no flat `.md` at the skills root, kebab skill names matching folder) | `node scripts/verify-rules-integrity.mjs` + sync drift diff over `.dsh` (CI) | CI |
| Canonical skills cite rules as `.md` and keep a verification section | `node scripts/verify-rules-integrity.mjs` (CI + pre-PR gate) | CI |
| Every repo-anchored path cited by a rule or skill resolves exactly (no basename fallback; catches directory drift after module moves) | `node scripts/verify-rules-integrity.mjs` | CI |
| UI/UX sanctioned-primitives vocabulary (components named in the UI/UX rules are still exported) | `node scripts/verify-rules-integrity.mjs` (UI/UX vocabulary gate) | CI |
| Local CI before commit (gates + path-aware unit tests) | `.githooks/pre-commit` (secrets + staged-file ESLint); `.githooks/pre-push` (blocks `main`, runs affected-only `pnpm ci:local` / `scripts/ci/local-ci.sh`) | hook + script |
| `drizzle-kit push` / destructive rm / .env reads | `.cursor/hooks/guard-shell.sh` (Claude + Cursor hooks) | hook |
| Tenant RLS enablement per table | `mms-schema-migrate/scripts/check-migrations.sh` | skill script |
| Faculty hierarchy, temporal primary integrity, and tenant isolation | `facultyAssignmentValidation.test.ts`, `facultyAppointmentsDb.integration.test.ts` | test |
| Faculty domain legacy surface (retired Teacher/FDA) + required schema | `pnpm run check:faculty-domain` (CI, `typecheck-lint`) | CI |
| `@mms/contracts` runtime purity | `pnpm run check:shared-purity` (CI, `typecheck-lint`) | CI |
| a11y serious/critical violations | `e2e/tests/a11y/a11y-shell.spec.ts` (CI e2e job) | test |
| Platform UI ownership (native controls, duplicate exports/JSX, semantic palette classes) | `apps/platform-web/src/platform/platformUiArchitecture.test.ts` | test |
| Configured coverage floors match the rule §5 snapshot | verifier parses each workspace `vitest.config.ts` and compares it with `mms-testing-observability.mdc` §5 | test + CI |
| Standards mirrors regenerated and staged with their source before commit | `.githooks/pre-commit` (`sync-all.sh` + `scripts/check-standards-staged.mjs` + verifier when standards paths are staged) + CI drift diff over `.agent .cursor .claude .dsh` and Copilot mirrors under `.github/instructions` / `.github/skills` | hook + CI |
| Work directory convergence (selection SSOT, two-layer bulk chrome, no dead adapters) | `pnpm run check:work-directory` | ratchet |
| Gold table header on every directory and catalog (one composition: Search, Filters, Show Deleted, View toggle, Columns; no IO/density/pill rows/header variants) | `ModuleWorkToolbar` contract tests (prop-key type + rendered order, Sessions = reference) + `pnpm run check:work-directory` (gold toolbar surface) | test + ratchet |
| Retired table-header wrappers (`WorkTaskToolbar`, `WorkListFiltersScaffold`) stay deleted across apps and modules | `pnpm run check:work-directory` (retired-wrapper scan) | ratchet |
| Data tables use `DataTable` / `WorkBatchTable` (no hand-rolled `<Table>` outside the report/ledger allowlist) | `pnpm run check:work-directory` | ratchet |
| Every table column is sized by a content `kind` (`MODULE_COLUMN_KIND_WIDTHS`) or explicit `width`; stale stored widths floor at the kind minimum | `pnpm run check:work-directory` (column literals) + `packages/contracts/src/__tests__/moduleColumnRegistryKinds.test.ts` (Work registries) | ratchet + test |
| Shared UI component governance (zero duplicate components across consoles, `@mms/ui` SSOT, zero orphaned imports) | `mms-shared-ui.mdc` (norm) + `pnpm run check:shared-ui` (CI + pre-PR gate) | rule + ratchet |
| Form contract architecture (no fire-and-forget `mutate`, no removed `lang` prop, no legacy live-collection store in form surfaces) | `apps/tenant-web/src/lib/forms/formContractArchitecture.test.ts` (frontend vitest, CI `test-frontend`) | test |
| Form UI primitives (no raw `input`/`select`/`textarea`/`button`/`label`, no literal placeholder/aria-label, no physical direction classes in form files) | `packages/fe-core/src/forms/formUiPrimitives.test.ts` (frontend vitest) | test |
| Form collection row identity (no index or index-derived keys in repeatable rows) | `packages/fe-core/src/forms/formCollectionKeys.test.ts` (frontend vitest, allowlist needs a reason) | test |
| Form inventory & draft-lifecycle ratchet (missing `saving`, no in-flight submit binding, missing dirty guard, stale `docs/forms-inventory.md`) | `pnpm run check:forms` (`scripts/check-form-architecture.mjs`; baselines may only decrease) + `pre-pr-review.sh` + CI `typecheck-lint` | ratchet |
| Form lifecycle adoption (in-flight binding / synchronous guard / identity reset / server-error mapping) | `pnpm run check:forms` baseline for the binding; the **synchronous** guard and server-error mapping are **advisory** (regex cannot prove behaviour) — listed by `check-form-architecture.mjs` and reviewed in `docs/forms-audit-2026-11-16.md` | ratchet + advisory |
| Physical directional CSS class text sweep (also covers plain `.ts` class strings ESLint cannot see) | `node .agent/skills/mms-ui-ux-design/scripts/check-bidi-classes.mjs` — **advisory**; ESLint `mms-bidi` remains the gate | script |
| Field-level form a11y (programmatic label, `aria-invalid`, `aria-describedby`, focus-first-invalid) | axe spec (`e2e/tests/a11y/a11y-shell.spec.ts`) + `smoke-a11y.sh` heuristics + form specs — **advisory** beyond axe | test + advisory |
| Reuse-first / consumer-compatible shared changes (`mms-dry` §1) | none — **advisory** (review discipline) | advisory |
| Test-first ordering (Red before Green) | none can prove ordering — **advisory**; `pnpm run check:tdd-pairing` warns when a changed backend domain file has no changed spec (pre-PR gate, never fails) | advisory |
| Adversarial audit report before completion | `.github/pull_request_template.md` §Adversarial Loophole Audit + `mms-code-review` `adversarial-audit-template.md` — **advisory** (self-review, no gate) | advisory |
| Every module-owned API route gated (`registerModuleAccess`), every route classified | `apps/api/src/__tests__/moduleAccessCoverage.test.ts` | test |
| Every tenant app-shell route classified in `TENANT_APP_ROUTE_ACCESS` | `apps/tenant-web/src/lib/config/routeAccess.test.ts` | test |
| Tier structure, trunk tests, review criteria, UI/UX Pro Max design intelligence | none — **advisory** (review discipline) | advisory |
| Contract DTO ↔ read-shape parity (a write body accepts the mapper's read shape) | reference test: `packages/contracts/src/__tests__/contactWriteSchema.test.ts` (round-trip) — generalise when a second module lands | test |
| Server-owned audit attribution (client `createdBy`/`updatedBy`/`createdAt` ignored) | reference test: `packages/modules/contacts/src/backend/__tests__/contactUseCases.test.ts` (attribution stamping) | test |
| Batched CDC outbox for bulk operations (audit stays per record) | reference test: `apps/api/src/__tests__/softDeleteOutboxCdc.test.ts` | test |
| Widget/aggregate field allowlist, `filters[]`, 400 on unsupported field | reference test: `packages/modules/contacts/src/backend/__tests__/contactRepositoryWidgets.test.ts` | test |
| Aggregate month/year buckets use the workspace timezone | reference test: `packages/modules/contacts/src/backend/__tests__/contactRepositoryMetrics.test.ts` | test |
| Derived projection lifecycle, archive/reactivate, batch-once, concurrency and read-only write stripping | reference test: `apps/api/src/__tests__/db-integration/contactsSystemTagsDb.integration.test.ts` | test |
| Required-module denial semantics (reachable code only) | reference test: `apps/api/src/__tests__/moduleAccessGuard.integration.test.ts` | test |
| Scoped offline outbox keys + single-flight flush | reference test: `packages/modules/contacts/src/frontend/tenant/lib/contactsSyncOutbox*.test.ts` | test |
| Restore provenance stamped by any resurrection (upsert/update) | reference test: `packages/modules/contacts/src/backend/__tests__/contactUseCases.test.ts` (upsert restore) | test |
| Cross-module read minimization + viewer field visibility | reference tests: `packages/modules/messaging/src/backend/__tests__/messagingRecipientsService.test.ts`, `apps/api/src/__tests__/messaging.integration.test.ts` | test |
| Attachment lifecycle (tenant path, owning-action gate, URL whitelist, unlink, sweep dry-run) | reference tests: `apps/api/src/__tests__/uploadsHardening.test.ts`, `apps/api/src/__tests__/attachmentStorageService.test.ts`, `apps/api/src/__tests__/attachmentSweepService.test.ts` | test |
| Derived-cache write-version guard (skip/delete raced snapshot) | reference tests: `packages/modules/contacts/src/backend/__tests__/contactDuplicateScanService.test.ts`, `packages/modules/contacts/src/backend/__tests__/db-integration/contactsConcurrencyDb.integration.test.ts` | test |
| Review findings closed with fix + test + status table | none — **advisory** (review/docs discipline) | advisory |


## Tenant = Platform Parity Principle

All rules in this directory apply **equally** to tenant workspace code and platform apex code. There is no separate ruleset for platform. Specifically:

| Rule | Applies to platform? |
|------|--------------------|
| Primitive components (`Button`, `FormModal`, `Table`, etc.) | ✅ Yes — no parallel platform forks |
| Design tokens (`@theme`, semantic colors, logical CSS) | ✅ Yes |
| WCAG AA a11y, logical CSS (Platform apex LTR-locked per `mms-settings-i18n.mdc` §5), touch targets | ✅ Yes |
| TanStack Query v5 factories, `AbortSignal` | ✅ Yes |
| Zod `.strict()` DTOs via `@mms/contracts` | ✅ Yes |
| File size cap (300 lines hard), naming | ✅ Yes |
| `ErrorState` with hint description on list failures | ✅ Yes |
| `notify.*` for all toasts | ✅ Yes |
| Fastify layering (routes → use-cases → repository ports → Drizzle adapters, `mms-api-interface.mdc` §2) | ✅ Yes |

The only *differences* are intentional domain split: `authenticatePlatform` vs `authenticateTenant`; platform uses `platformUserCan`/`requirePlatformPermission` instead of `can()`; platform WS uses existing `/api/ws` tenant channel or its own mechanism — **no new parallel stacks**.

## Skills (Workflows)

`.cursor/skills/` — task-discovered workflow guides. Index: [../skills/README.md](../skills/README.md). Overview: [../../AGENTS.md](../../AGENTS.md).

Rules = norms/SSOT. Skills = workflows/checklists that **point** at rules (do not re-author norms).

Every rule starts with a **Workflow skills:** line; the full topic→rule→skill map is the Ownership matrix above. Quick routing:

| When working on… | Invoke skill |
|------------------|--------------|
| New module / three-tier page | `mms-module-page` (+ `mms-module-work` / `mms-module-setup`) |
| REST Query hooks / optimistic policy | `mms-query-factories` |
| Drizzle DDL / FORCE RLS | `mms-schema-migrate` |
| Auth / CSRF / cookies / RBAC | `mms-backend-security` |
| Fastify routes / `inject()` | `mms-backend-api` |
| FE shell / apiClient | `mms-frontend` |
| FormModal / Zod forms | `mms-form-architecture` |
| **Form inventory / lifecycle audit** — every form surface, reset/double-submit/cache bugs, module sweeps | **`mms-form-architecture`** (run `/form-audit` workflow) |
| Backup wipe-restore | `mms-backup-restore` |
| Audit trails / tamper-evidence / retention | `mms-audit-trail` |
| Dep upgrades / catalogs | `mms-dependency-upgrade` |
| axe / focus-return | `mms-a11y-smoke` |
| UI design system / styles / palettes / UX guidelines | `ui-ux-pro-max` |
| **Shared UI audit** — duplicate components, orphaned imports, `@mms/ui` SSOT, pre-deletion cleanup | **`mms-shared-ui`** (run `/shared-ui-audit` workflow) |
| Soft-delete / trash lifecycle / hard-purge | `mms-soft-delete` |
| Migration debt | `mms-migration-fixes` |
| PR / self-review | `mms-code-review` |
| Platform Apex console / administration | `mms-platform-console` |
| Faculty appointments / temporal exclusions | `mms-faculty-domain` |
| Student admissions / attendance / exams | `mms-student-lifecycle` |
| WebSocket `/api/ws` / realtime invalidation | `mms-realtime-events` |
| CI ratchets & boundary check diagnostics | `mms-ci-ratchets` |
| Database seed fixtures & demo resets | `mms-seed-fixtures` |
| In-app notifications & unread alerts | `mms-notifications` |
| Bulk CSV data import & onboarding | `mms-data-import` |
| Tenant users & staff role provisioning | `mms-user-management` |

## Agent Mirrors

| Tool | Rules | Skills |
|------|-------|--------|
| **Antigravity** | `.agent/rules/*.md` | `.agent/skills/` |
| **Claude Code** | `.claude/rules/*.md` | `.claude/skills/` |
| **Cursor** | `.cursor/rules/*.mdc` (canonical for rule bodies) | `.cursor/skills/` |
| **DeepSeek Harness** | `.dsh/rules/*.md` (generated index: `.dsh/AGENTS.md`) | `.dsh/skills/` (discovered at project rank 100) |
| **GitHub Copilot** | `.github/instructions/*.instructions.md` (`applyTo` mirrors rule scopes) | `.github/skills/` |

**Sync policy:** rule bodies are identical modulo the `.mdc` → `.md` rule-reference rewrite; only frontmatter differs otherwise (Cursor: `globs` + `alwaysApply`; Antigravity: `trigger`; Claude: `paths` or always-on; Copilot: `applyTo`; DSH: none — rules load on demand). Copilot's unscoped universal rule maps to `applyTo: "**"` because its instruction format has no model-decided trigger. Cross-references use `.mdc` in Cursor and `.md` in other mirrors.

After editing standards:

```bash
bash .agent/scripts/sync-all.sh
node scripts/verify-rules-integrity.mjs
```

## PR / Change Checklist

- [ ] `pnpm typecheck` && `pnpm test`
- [ ] Frontend lint if touched: `cd apps/frontend && pnpm lint`
- [ ] No new hardcoded labels/colours — see `mms-settings-i18n.mdc` (en/ar/ur/fa) + registries
- [ ] Module tiers respect isolation boundaries in `mms-module-architecture.mdc`
- [ ] Person-directory Work: `directoryViews: ['table','cards']` (never `list`) — `mms-module-architecture.mdc` §3
- [ ] Bulk PUT upsert / ban wipe-missing-rows — `mms-api-interface.mdc` §5; form close after `mutateAsync` — `mms-form-architecture.mdc` §2
- [ ] Form touched: `pnpm run check:forms` green, `docs/forms-inventory.md` regenerated, guarded submit + identity reset + dirty guard in place — `mms-form-architecture.mdc` §2, §8
- [ ] Write Zod `.strict()` — `mms-form-architecture.mdc`
- [ ] Work column widths persist (local + `/column-preferences`; merge preserves device widths) — `mms-module-architecture.mdc` §3
- [ ] Dashboard/report KPI cards use `/metrics` where available — `mms-reports.mdc`
- [ ] Setup Fields / form: tab enablement SSOT + enabled fields render in form **and** drawer — `mms-fields.mdc` / `mms-form-architecture.mdc`
- [ ] Shared logic in `@mms/contracts` if cross-app or 2+ modules
- [ ] **Shared UI governance**: zero duplicate primitive files in `platform/` or `tenant/`; run `pnpm run check:shared-ui` to confirm no orphaned imports, cross-console leaks, or facade violations — `mms-dry.mdc` §1 · `mms-ui-ux-design.mdc` §1 · skill `mms-shared-ui`
- [ ] **Legacy UI cleanup**: if deleting component files, run `pnpm typecheck && pnpm --filter mms-tenant-web lint && pnpm --filter mms-tenant-web build` **before** deletion, and the same suite + `pnpm run check:shared-ui` **after** — `mms-dry.mdc` §4
- [ ] Touched app files stay under the hard 300 lines; splits keep public import barrels — `mms-structure-naming.mdc`
- [ ] No commit unless user requested
- [ ] Update all applicable rule/skill mirrors, including `.github/instructions/` and `.github/skills/`, when changing canonical standards: `bash .agent/scripts/sync-all.sh` + `node scripts/verify-rules-integrity.mjs`
- [ ] Auth/write routes: `mms-auth-security.mdc` (do not OR entity write with `canEditSetup`)
- [ ] Backup/restore: admin + `canBulkSync`, safety backup + password step-up, sync timeout rollback, strip secrets / exclude credential tables — `mms-settings-i18n.mdc` / `mms-data-layer.mdc` / `mms-auth-security.mdc`
- [ ] Soft-delete: 3-tier indexes, partial unique indexes `WHERE deleted_at IS NULL`, URL sync `?view=trash`, 23505 conflict trap, session invalidation, outbox CDC — `mms-soft-delete`
- [ ] New UI: `mms-ui-ux-design.mdc` keyboard + labels + §4 responsive checklist (375 / 768 / 1440)
- [ ] Backend domain change: Red-phase evidence recorded in the PR body — `mms-tdd.mdc` §1–§2
- [ ] New `@mms/contracts` pure helpers: unit test per `mms-tdd.mdc`

## Removed / Merged (History)

| Removed | Merged into |
|---------|-------------|
| `antigravity-global.mdc` | Renamed & generalized to `mms-agent-universal.mdc` |
| `mms-ai-editing.mdc` | `mms-core` + `mms-agent-universal` |
| `mms-ops.mdc`, `mms-production-ports.mdc`, `mms-linux-compatibility.mdc`, `mms-ci.mdc`, `saas-architecture.mdc` | `mms-ops-infrastructure.mdc` |
| `mms-ui-visual.mdc`, `mms-ui-rendering.mdc`, `mms-ui-tabs.mdc`, `mms-ui-forms.mdc`, `mms-a11y.mdc` | `mms-ui-ux-design.mdc` |
| `mms-module-work.mdc`, `mms-module-setup.mdc`, `mms-module-isolation.mdc`, `mms-module-crosscutting.mdc`, `mms-background-jobs.mdc` | `mms-module-architecture.mdc` |
| `mms-shared-dry.mdc` | `mms-dry.mdc` |
| `mms-database.mdc`, `mms-query.mdc` | `mms-data-layer.mdc` |
| `mms-structure.mdc`, `mms-naming.mdc` | `mms-structure-naming.mdc` |
| `mms-auth.mdc`, `mms-rbac.mdc`, `mms-tenant.mdc`, `mms-security.mdc` | `mms-auth-security.mdc` |
| `mms-config.mdc`, `mms-settings-navigation.mdc`, `mms-i18n.mdc` | `mms-settings-i18n.mdc` |
| `mms-frontend.mdc`, `mms-api.mdc` | `mms-api-interface.mdc` |
| `mms-contacts.mdc`, `mms-contact-link.mdc` | Completely Deleted |
| `mms-testing.mdc`, `mms-observability.mdc` | `mms-testing-observability.mdc` |

<!-- Split (not removed): the TDD protocol moved out of `mms-testing-observability.mdc` §1 into `mms-tdd.mdc` (2026-10-29) so it loads for backend domain source files. -->

## Verify in Cursor

**Settings → Rules** — 2 always-apply rules (`mms-core`, `mms-completion-review`) + 22 scoped rules when matching paths are open (**24 total**).
