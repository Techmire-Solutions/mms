# ADR-024: Local CI Parity Contract

- **Status:** Accepted & Enforced
- **Date:** 2026-12-06
- **Deciders:** Repository maintainers
- **Related:** [ADR-007](./007-mandatory-automated-verification-gates.md), [ADR-023](./023-file-structure-and-packaging-contract.md)

## Context

On 2026-12-06 a PR passed `pnpm ci:local` and failed GitHub on the **Frontend Coverage Gate**
(`apps/platform-web` branches 39.78% < 40%). The local runner had no coverage step at all. The same class
of gap existed for the build job (a Dependabot `react-table` major broke `@mms/fe-core` types and was only
caught remotely), for the shared-library build CI does before every test job, and for macOS-only path-case
bugs. Local CI and the workflow had drifted because each kept its own copy of the path filters and its own
list of checks.

A gate that cannot fail locally is only half a gate: it moves the feedback loop to a 15-minute remote run
and to whoever notices the red PR.

## Decision

1. **`.github/workflows/ci.yml` is the single source of truth** for path buckets and `test_scope`.
   `scripts/ci/ci-plan.mjs` parses the `changes` job's `filters:` block and `local-ci.sh` consumes it, so a
   CI filter edit cannot silently desynchronise local scope. The parser fails closed.
2. **`pnpm ci:local` is the parity gate** (the pre-push hook runs it): frozen-lockfile install, workspace
   library build, every gate, full typecheck/lint, full unit suites **with the CI coverage thresholds**,
   production build plus bundle/PWA/deploy-artifact budgets, and the dependency audit. Scope mirrors the
   PR's `test_scope`: `full` runs global coverage floors; `changed` runs changed-file coverage with the CI
   floors (frontend 60, backend 55).
3. **`pnpm ci:fast` is the iteration path** (affected typecheck, changed-file lint, changed tests, no
   coverage/build) and is never a pre-push substitute.
4. **`pnpm ci:local:full`** adds Postgres-backed DB/RLS/coverage ratchets, Playwright, and Lighthouse.
5. **Every CI validation command is either local or explicitly cloud-only.** `scripts/ci/ci-parity.test.mjs`
   fails `test:scripts` when `ci.yml` gains a check with no local counterpart and no documented
   cloud-only reason.
6. **Environment fidelity is enforced:** pnpm must equal `packageManager`, Node major must equal `.nvmrc`
   unless `--allow-node-mismatch` is passed, `CI=true` is set for test phases, and `--offline` skips only
   the network audit (recorded as skipped, never silently green).
7. **Portability is a local check:** `pnpm run check:path-case` resolves relative/`@/` imports and compares
   each path segment against `readdirSync`, catching the case-insensitive-macOS failure class.

## Amendment (2027-01-02): check what the change can reach

Three of every four PRs touched a shared package, and any shared edit forced `full` scope, so most PRs ran
all ~2,870 unit test files twice: once locally and once on GitHub.

- `scripts/ci/affected-tests.mjs` now selects tests by following imports from the diff. It maps package
  exports from `dist/` back to `src/` and follows named imports through re-export barrels, which
  `vitest --changed` cannot do. Tests that read the source tree from disk always run.
- `full` scope remains for tooling, config, dependency and workflow changes, for a change that reaches more
  than half the suites, and when a source import cannot be resolved.
- `pnpm ci:local` in `changed` scope no longer repeats the production build; CI's required `build` job does it.
- **Pushes to `main` always run everything**, and `deploy.yml` promotes only a green push run, so a test
  the selection misses blocks the deploy instead of reaching production.
- Known limit: a translation edit re-tests files that mention the key literally, not keys built at runtime.

Decision items 2 and 3 above describe `full` scope; this section governs `changed` scope.

## Consequences

- A green pre-push is a strong predictor of a green PR; the coverage and build classes that failed remotely
  now fail locally first.
- Full-scope local parity takes 15–30 minutes; `ci:fast` keeps the iteration loop at 2–3 minutes.
- Cloud-only checks stay cloud-only and are named in the summary: gitleaks full history, actionlint/zizmor,
  dependency-review, provenance/attestation, release packaging, Playwright browsers, Postgres, Lighthouse.
- The parity test makes CI drift a red build instead of a silent gap.

## Enforcement

- `scripts/ci/ci-plan.mjs` + `scripts/ci/ci-plan.test.mjs` — workflow-derived scope.
- `scripts/ci/ci-parity.test.mjs` — CI step ↔ local command registry.
- `scripts/check-path-case.mjs` + `scripts/ci/path-case.test.mjs` — portability gate.
- `scripts/ci/local-ci.sh` — the parity runner; `scripts/ci/explain-run.sh` maps a red run to its local command.
