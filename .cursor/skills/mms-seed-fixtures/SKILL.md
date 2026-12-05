---
name: mms-seed-fixtures
description: Authors/maintains DB seed scripts, demo fixtures, module resets. Use when seed data/E2E fixtures. Do NOT use for prod DDL (use mms-schema-migrate) or wipe-restore (use mms-backup-restore).
license: Proprietary
metadata:
  owner: mms-platform
  last-verified: 2026-10-29
---

# MMS Database Seed Scripts & Test Fixtures

**Rules (norms SSOT):** `mms-ops-infrastructure.mdc` (dev setup) · `mms-testing-observability.mdc` (test isolation) · `mms-tdd.mdc` (fixtures used by specs) · `mms-data-layer.mdc` §1 (tenant constraints).

## When to use

- Resetting or re-populating local development databases (`apps/api/src/scripts/resetDb.ts`)
- Creating seed scripts for newly implemented entity modules (contacts, students, faculty, finance)
- Seeding apex platform administrative users (`seedSuperUser.ts`, `reset-platform-users.ts`)
- Generating deterministic tenant data fixtures for Playwright E2E suites

## 1. Topological Reset & FK Ordering

MMS enforces foreign key integrity across tables. Resetting or seeding tables must follow strict topological dependency ordering:
1. `workspaces` (base tenant anchor) + `auth_artifacts` (auth challenges, when seeding sessions)
2. `contacts` (person identity core)
3. `tenant_users`, `students`, `faculty` (entity models linked to contacts)
4. `sessions`, `enrollments`, `faculty_departments` (academic structures)
5. `attendance`, `examinations`, `finance_invoices` (transactional records)

Use `apps/api/src/scripts/resetAllModulesTopological.ts` when wiping and resetting tenant data to avoid foreign key violation traps.

## 2. Standardized Seed Scripts Inventory

Located under `apps/api/src/scripts/`:

| Seed Target | Script Path | Output Entity Count |
|---|---|---|
| Full DB Reset | `apps/api/src/scripts/resetDb.ts` | Complete baseline schema + demo tenant |
| Super User | `apps/api/src/scripts/seedSuperUser.ts` | Platform apex admin user |
| Contacts | `apps/api/src/scripts/seed-20-contacts.ts` | 20 deterministic contacts |
| Students | `apps/api/src/scripts/seed-20-students.ts` | 20 students linked to contacts |
| Faculty | `apps/api/src/scripts/seed-20-faculty.ts` | 20 faculty staff records |
| Invoices | `apps/api/src/scripts/seed-20-invoices.ts` | 20 fee invoices & ledger entries |
| Sessions | `apps/api/src/scripts/seed-20-sessions.ts` | 20 academic sessions |

## 3. Seed Execution Commands

```bash
# Full local database reset
pnpm --filter mms-api db:reset

# Seed specific module fixtures via tsx
pnpm --filter mms-api exec tsx src/scripts/seed-20-contacts.ts
pnpm --filter mms-api exec tsx src/scripts/seed-20-students.ts
pnpm --filter mms-api exec tsx src/scripts/seed-20-faculty.ts
```

## 4. Invariants for New Seed Authors

- **Deterministic data**: Avoid random timestamps or IDs in fixtures; deterministic values prevent brittle E2E tests.
- **Tenant isolation**: Always specify the target workspace ID (`ws-demo` or tenant context) so seed rows never land with null or invalid tenant keys.
- **RFC 8785 Audit Rows**: If seeding transactional entities that require tamper-evident logging, ensure audit outbox events are properly created or skipped appropriately for bulk fixtures.

## Verification

- Re-run the reset/seed command twice on a scratch database; both runs complete without FK errors and produce identical row counts (determinism).
- Every seeded row carries the intended `workspace_subdomain`; spot-check with a tenant-scoped query rather than a global count.
- Suites that consume the fixtures stay green: `pnpm --filter mms-api test <fixture-dependent-suite>` and `pnpm test:e2e` for the journeys built on them.

## References

- Database Seed & Fixture Recipes: `references/seed-fixture-recipes.md`

## Related skills

`mms-dev-setup`, `mms-testing-e2e`, `mms-schema-migrate`, `mms-student-lifecycle`, `mms-faculty-domain`.
