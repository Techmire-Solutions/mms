# ADR-023: File-Structure and Packaging Contract

- **Status:** Accepted & Enforced
- **Date:** 2026-12-06
- **Deciders:** Repository maintainers
- **Supersedes:** none (extends [ADR-022](./022-module-package-contents-and-exports.md))

## Context

The owner rule (`mms-structure-naming` §1) described a tree that no longer existed: it told agents to put
new tenant features under `apps/tenant-web/src/tenant/features/`, while every domain feature had already
moved into `packages/modules/<slice>/src/frontend/tenant`. It also omitted the `tooling/` root that
`check:topology` requires, and another rule (`mms-dry` §3) still claimed `apps/api` owns routes, services,
repositories and Drizzle schemas. Two norms, one tree, opposite answers.

The gaps were silent: root directories were not a closed set, a module could declare an `exports` audience
folder that did not exist, and dead export keys accumulated after extractions (331 keys across eight
modules, including `@mms/mod-tasks` exporting `enrollments.service`). No gate looked at any of it, and no
check compared the rule text with the gate's own declaration.

## Decision

1. **Closed root set.** The repository root holds exactly `apps/`, `docker/`, `docs/`, `e2e/`, `packages/`,
   `perf/`, `scripts/`, `tooling/`. The list is declared twice — the `structure-roots` block in
   `mms-structure-naming` §1 and `PROJECT_ROOTS` in `scripts/check-topology.mjs` — and
   `scripts/ci/structure-contract.test.mjs` fails if the two disagree. A new root requires an ADR, the
   constant, the rule block, and a `.github/CODEOWNERS` row in the same change.
2. **Tenant ownership default.** A new tenant domain feature ships in its module
   (`packages/modules/<slice>/src/frontend/tenant`, with the API in the same module's `src/backend`). The
   tenant app keeps shells only: the settings shell, routing, pages, cross-feature hook facades, providers,
   `components/{app,common,routing,entry}`, and `lib/`. The platform console stays app-owned by design
   ([ADR-021](./021-two-web-apps-one-api-host.md)).
3. **Two packaging classes.** *dist* — `@mms/contracts`, `@mms/db`, `@mms/be-core`, and a module's
   `shared`/`backend/*`: targets resolve to `dist/` and carry a `types` condition. *source* — `@mms/ui`,
   `@mms/fe-core`, and a module's `frontend/**`: targets resolve to `src/*.ts(x)` and declare
   `"sideEffects": false`.
4. **Exports are exact.** Every target is extension-complete (`./src/app/*.tsx`, never `./src/*`), because a
   Node `exports` target does not fall through to another extension. An audience declared in `exports` must
   have a matching source folder. No module may export `"."`.
5. **Dead keys are registered, not ignored.** `scripts/ci/exports-contract-baseline.json` records the
   exact package/key pairs that were already dead when the gate landed. The register only shrinks: a new
   dead key fails, and a fixed key fails until the register is regenerated with
   `node scripts/check-module-exports.mjs --update-baseline`.

## Consequences

- An agent reading any rule now gets one placement answer; the owner rule loads for `apps/**`,
  `packages/**`, `e2e/**`, `tooling/**`, `scripts/**`, and the root configs it governs.
- Root/topology drift, phantom audiences, malformed export maps, and new dead keys fail locally
  (`pnpm ci:local`) and in CI.
- 331 dead export keys become visible, trackable debt instead of invisible public API.

## Enforcement

- `pnpm run check:topology` — closed roots, module naming/audiences, declared-vs-real audience folders.
- `pnpm run check:module-exports` — consumer resolution + the workspace `exports` contract + the register.
- `pnpm run test:scripts` — `scripts/ci/structure-contract.test.mjs`, `topology.test.mjs`,
  `module-exports.test.mjs`.
- `node scripts/verify-rules-integrity.mjs` — the rule corpus and its mirrors stay in sync.
