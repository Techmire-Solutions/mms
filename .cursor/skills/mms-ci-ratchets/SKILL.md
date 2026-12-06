---
name: mms-ci-ratchets
description: Diagnoses/resolves CI ratchets and pre-commit checks (backend-boundaries, code-norms, db-projections, work-directory, verify-rules-integrity). Use when a ratchet fails. Do NOT use for unit/E2E tests (use mms-testing-e2e) or env setup (use mms-dev-setup).
license: Proprietary
metadata:
  owner: mms-platform
  last-verified: 2026-10-29
---

# MMS CI Ratchets & Quality Gates

**Rules (norms SSOT):** `mms-completion-review.mdc` (mandatory self-review) · `mms-agent-universal.mdc` §1 (enforcement principle) · `mms-core.mdc` §3 (workflow discipline).

## When to use

- A pre-commit, pre-push, or CI script fails on a `check:*` ratchet
- Verifying boundary rules before creating a PR or pushing changes
- Investigating code-norm violations, 300 LOC limits, or architecture leaks

## 1. The Core Ratchet Registry

All rules in MMS are either machine-enforced or explicitly labelled advisory (`mms-agent-universal.mdc`). The custom ratchets in `scripts/` ensure architecture cannot silently degrade:

| Command | Script Path | What It Enforces | Remediation Recipe |
|---|---|---|---|
| `pnpm run check:backend-boundaries` | `scripts/check-backend-boundaries.mjs` | Routes cannot directly import DB repositories or `drizzle-orm` | Route handlers must call domain use-cases / services |
| `pnpm run check:code-norms` | `scripts/check-code-norms.mjs` | 300-line hard file limit, zero `any`, raw hex colors | Split files into focused components, use `@theme` CSS tokens |
| `pnpm run check:db-projections` | `scripts/check-db-projections.mjs` | Prohibits unconstrained `select()` wildcard projections | Explicitly select required column sets in SQL/Drizzle queries |
| `pnpm run check:work-directory` | `scripts/check-work-directory.mjs` | 8 Work directory invariants (no CSS dual render, `DataTable` SSOT) | Use `DataTable` / `WorkBatchTable` and `DirectoryEntityCard` composites |
| `pnpm run check:shared-ui` | `scripts/check-shared-ui.mjs` | Zero duplicate UI primitives across Tenant & Platform | Import primitives from `@mms/ui`; eliminate console forks |
| `pnpm run check:shared-purity` | `.agent/skills/mms-shared-package/scripts/check-shared-exports.sh` | Pure TypeScript only in `@mms/contracts` (no DOM/Node/React) | Move UI/runtime logic to consuming app packages |
| `pnpm run check:faculty-domain` | `scripts/check-faculty-domain.mjs` | Prohibits retired legacy terms (`/api/teachers`, `FDA`) | Use `facultyDesignations`, `facultyAssignments`, `facultyDepartments` |
| `pnpm run check:migrations-forward-only` | `scripts/check-migrations-forward-only.mjs` | Applied migrations are immutable | Only append new sequential forward DDL migrations |

## 2. Hard Anti-Patterns (Banned Operations)

- **Never bypass with lint suppression**: Using `eslint-disable`, `@ts-ignore`, or comment hacks to bypass ratchet errors is strictly prohibited (`mms-agent-universal.mdc` §1).
- **Never modify historical migrations**: If an index is missing, add a forward migration; never edit past SQL migration files (`mms-data-layer.mdc` §7, skill `mms-schema-migrate`).
- **Never rename barrels during refactoring**: Public exports in `index.ts` must maintain backward compatibility.

## 3. Pre-Commit / Pre-Push Local CI

Before committing or pushing, run the unified local CI script:

```bash
# Parity with CI (gates + coverage + build budgets) — the pre-push gate
pnpm ci:local

# Affected-only iteration (no coverage/build)
pnpm ci:fast

# Rules/skills changed?
node scripts/verify-rules-integrity.mjs
```

## Verification

- Re-run the exact failing ratchet first: `pnpm run <check:name>` (or `node scripts/check-*.mjs --changed` for the affected-only form) and confirm it exits 0.
- Then the full gate set: `pnpm ci:local` (gates + unit suites with coverage + build budgets) and `node scripts/verify-rules-integrity.mjs` when rules/skills changed.
- A ratchet fix is complete only when the same command that failed now passes **and** no suppression (`eslint-disable`, `@ts-ignore`) was added.

## References

- AST & Heuristic Remediation Guide: `references/ratchet-remediation-guide.md`

## Related skills

`mms-code-review`, `mms-testing-e2e`, `mms-shared-ui`, `mms-shared-package`.
