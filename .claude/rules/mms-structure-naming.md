---
description: Directory structure, colocation, 300 LOC file limits, and symbol/casing naming conventions
paths:
  - "apps/*/src/**"
  - "packages/**/src/**"
  - "e2e/**"
  - "scripts/**"
  - "tooling/**"
  - "package.json"
  - "pnpm-workspace.yaml"
  - "turbo.json"
  - "tsconfig.base.json"
---

# MMS File Structure & Naming Conventions

**Workflow skills:** FE feature scaffolding → `mms-frontend` · shared UI governance → `mms-shared-ui` · shared barrels/exports → `mms-shared-package` · module page layout → `mms-module-page` · module package contents → ADR-022 (`docs/adr/`).

## 1. Monorepo & Directory Structure

- **Closed root set:** the repository root holds exactly the trees below (ADR-023). A new top-level project directory requires an ADR, a `check:topology` allowlist entry, and a `.github/CODEOWNERS` row in the same change.

<!-- structure-roots:start -->
- `apps/`
- `docker/`
- `docs/`
- `e2e/`
- `packages/`
- `perf/`
- `scripts/`
- `tooling/`
<!-- structure-roots:end -->

- **Topology:** `apps/tenant-web/` (React SPA), `apps/platform-web/` (Platform Console SPA), `apps/mobile/` (Flutter staff app, outside the pnpm workspace; ADR-028), `apps/api/` (Fastify host: kernel + composition), `packages/modules/` (`@mms/mod-<slice>` vertical business domains), `packages/contracts/` (`@mms/contracts` types/contracts/pure utils), `packages/be-core/` (`@mms/be-core` backend kernel), `packages/fe-core/` (`@mms/fe-core` frontend runtime), `packages/ui/` (`@mms/ui` design-system primitives/composites and theme tokens), `tooling/` (shared `eslint-config`, `typescript-config`, `tailwind-config`), `docs/` (ADR journal + registers), `scripts/` (quality gates, i18n tooling, ops/deploy), `e2e/` (Playwright), `perf/` and `docker/` (local performance baselines and compose assets).
- **Tenant ownership default:** a new tenant domain feature belongs in its module — `packages/modules/<slice>/src/frontend/tenant/**` (page, hooks, lib, components) plus `packages/modules/<slice>/src/backend/**` for its API. The tenant app is a shell: app-owned trees are only `tenant/features/settings/**`, `tenant/routes/**`, `tenant/pages/**`, `tenant/hooks/**` (cross-feature facades), `providers/**`, `components/app/**`, `components/common/**`, `components/routing/**`, `components/entry/**` and `lib/**` (apiClient, branding runtime, query config). A new domain feature added under the tenant app's `features/` folder is a defect.
- **Platform console:** app-owned by design — `apps/platform-web/src/platform/features/{feature}/` (`{Feature}Page.tsx`, `components/` for UI only, `hooks/`/`lib/` for logic), plus `platform/features/shell/`, `platform/features/auth/`, `platform/hooks/` and `platform/routes/` (ADR-021). It imports primitives directly from `@mms/ui`.
- **Packaging classes:** every workspace package declares one class in its `exports` map (ADR-022):
  - *dist* — `@mms/contracts`, `@mms/db`, `@mms/be-core`, and a module's `shared`/`backend/*`: targets resolve to `dist/` and carry a `types` condition.
  - *source* — `@mms/ui`, `@mms/fe-core`, and a module's `frontend/**`: targets resolve to `src/*.ts(x)` and are consumed by the Vite apps.
  - Every target ends in a file extension or an extension-complete wildcard (`*.tsx`, `*.ts`); an extensionless catch-all cannot resolve under Node `exports` semantics and is banned. Source-class packages declare `"sideEffects": false`. Enforced by `check:module-exports`.
- **Frontend Colocation:** Reusable design-system primitives live in `packages/ui` (`@mms/ui`) and are imported from there directly — the app-local `components/ui/` re-export shims were retired, so neither app keeps a local primitive layer; app-level composites in `@/components/app/`; shared engines/shells (`DataTable`, `WorkBatchTable`, module-tier shells) live in `packages/fe-core/src/components/`; entity descriptors in `@/components/common/`; feature-shaped component libs in `@/components/<name>/` (`template-editor`, `messageComposer`, `contact-action`, `sequence-numbering`). Generic hooks in `@/hooks/`; UI-presentation helpers in `@/lib/ui/`; shared libs in `@/lib/`; server-backed document-template hooks/API in `packages/fe-core/src/documentTemplates/` (imported as `@mms/fe-core/documentTemplates/*`) and editor internals in `@/components/template-editor/` (`mms-document-templates.md`). Cross-feature tenant hooks in `tenant/hooks/`. Duplicate UI component implementations across consoles are strictly banned. Enforced by `pnpm run check:frontend-structure` and `pnpm run check:shared-ui`.
- **Backend Vertical Modules (ports & adapters):** every business domain lives in its own `@mms/mod-<slice>` package; inside it, `packages/modules/contacts/src/backend/` isolates `use-cases/**` (business logic + DI composition root), `repository/**` — a **port** (`<slice>Repository.ts`, types only) plus an **adapter** (`<slice>RepositoryAdapter.ts`) binding the port to the module's SQL in `repository/db/**` (the only layer importing `drizzle-orm`) — `routes/**`, `services/**` and `jobs/**`. `apps/api/src` holds only kernel/composition code (`compose.ts`, `bootstrap`, `plugins`, app-level `routes/`) plus the `modules/<slice>/adapters.ts` port bindings; a module never imports another module (declare a port instead). Route files must not import `db/repositories`/`drizzle-orm` (`check:backend-boundaries`, baseline 0); use-case files reach storage only through the module port. Kernel services under `apps/api/src/services/**` depend on the typed seam in `apps/api/src/db/ports/**`: services and use-cases must not import `db/repositories/**` or `drizzle-orm` (enforced at zero by `check:backend-structure`). Adapters, composition and existing `apps/api/src/lib/**` helpers remain allowed importers. SQL-backed reconciliation/projection services that need Drizzle belong in a module service folder such as `{module}/{concern}/` (contacts: `packages/modules/contacts/src/backend/systemTags/`) or a repository adapter — not in `use-cases/**`, which would increase the structure ratchet.
- **`@mms/contracts` Layout:** Domain-organized into per-domain folders under `packages/contracts/src/` (`core`, `auth`, `contacts`, `students`, `faculty`, `sessions`, `enrollments`, `examinations`, `attendance`, `hasanat`, `obligations`, `finance`, `messaging`, `branding`, `settings`, `dashboard`, `reports`, `audit`, `backup`, `documents`, `erd`, `demo`, `i18n`, plus `contracts`/`schemas`/`dataTransfer`). The `src/` root holds **only** the public barrel `index.ts`. Consumers import `@mms/contracts` or the declared subpaths (`tenantUtils`, `translations/{en,ar,ur,fa}`) only. Enforced by `pnpm run check:shared-structure` + `check:shared-purity`.

## 2. Naming Conventions

- **File basenames (advisory until ratcheted):** `*.tsx` components are PascalCase (allowlisted: entry modules, test files, and the descriptor maps); `*.ts` modules are camelCase (allowlisted: migrations); directories are kebab-case. A new file that breaks the convention is named in review until `check:code-norms` grows the ratchet.
- **UI-DB Casing Symmetry:** Database columns (`snake_case`), TypeScript identifiers (`camelCase`/`PascalCase`), and UI labels must align semantically. If UI says "Contact Role", DB is `contact_role` and TS is `contactRole` / `ContactRole`. Abbreviations or generic names (`role`) are banned.
- **Protocol Imports & URLs:** Prefix core imports with `node:` (`node:fs/promises`, `node:crypto`, `node:path`). Use WHATWG `new URL()`; legacy `url.parse()` is forbidden.
- **Title Case Formatting:** Latin display names must standardize to Title Case on save boundaries using `applyTitleCaseRecursive` (`@mms/contracts`). Exclude IDs, emails, dates, URLs, and non-Latin scripts (ar/ur/fa).
- **Banned Symbols:** Never use generic words (`data`, `info`, `helper`, `util`) as sole variable/file names. Ban legacy terms (`persona`/`Persona`) and temporary suffixes (`tmp`, `old`, `new`, `copy`).

## 3. Code Organization & Splitting Thresholds

- **Hard Cap 300 Lines:** No source file (`.ts`, `.tsx`, `.js`) may exceed **300 lines** (ratcheted by `pnpm run check:code-norms`; prefer ≤220 for new FE shells). Exceptions: translation dictionaries, `schema.ts`, test suites, generated contract data (`*/runtimeContract.generated.ts`, emitted from `rootContract` by `scripts/generate-runtime-contract.mjs` and drift-checked by `packages/contracts/src/contracts/runtimeContract.test.ts`). Proactively split into dedicated sub-components, custom hooks, or utility modules before adding new features.
- **Preferred Decompositions:**
  - Page/panel logic: `use*PageController` / `use*Controller` (mutations, state, effects).
  - Action clusters: `use*Actions` / `*ActionHandlers` (save, bulk, restore handlers).
  - Presentational chunks: `*Section` / `*Panel` / `*Table` / `*Modal` (pure UI).
  - Pure transforms: `*Utils.ts` (promote to `@mms/contracts` when used by >= 2 modules).
- **Layer Decoupling:** UI components handle presentation only. Move data fetching, side effects, and state orchestration to hooks/services.
- **Boundary Invariants:** Ban direct cross-feature imports between `tenant/features/*`. Route through facades (`@/tenant/hooks/collections/*`) or `@mms/contracts`.
- **Stable Barrels:** Re-export from original entry points; use named exports everywhere (default exports only for lazy-loaded `{Module}Page.tsx`).
