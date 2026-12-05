---
trigger: always_on
description: MMS core invariants, standards mirroring, security, boundaries, and limits
---

# MMS Core Invariants

**Workflow skills:** orientation → `antigravity-workspace` · standards authoring/sync → `mms-agent-standards` · review → `mms-code-review`.

## 1. Critical Invariants
- **Protected Zones:** Never edit migrations, auth middleware, CI/CD, or root configs without explicit consent.
- **Tenant Isolation:** Enforce RLS (`SET LOCAL app.current_tenant`) + `can()`. Never trust client IDs.
- **Data Safety:** RFC 8785 JSON audit outbox; soft-delete (`WHERE deleted_at IS NULL`); forward-only DDL.

## 2. Boundaries & Limits
- **Layers:** `@mms/contracts` = pure types/DTOs. `@mms/ui` = unified shared UI component primitives. TanStack Query server authority. Zero cross-feature imports.
- **Shared UI Governance:** `@mms/ui` is the single source for reusable components; run `pnpm run check:shared-ui` before cleaning up legacy UI files. Norms → `mms-shared-ui.md` · `mms-dry.md` §1 · workflow `/shared-ui-audit`.
- **Limits:** Strict TypeScript (zero `any`, no unsafe casts). 300 LOC hard cap per source file (ratcheted by `check:code-norms.mjs`).
- **Modern Web Baseline:** Modern evergreen browsers. Execute `modern-web-guidance` first on all HTML/CSS/DOM/client-side JS tasks; zero polyfills; Baseline features native behind feature detection (`AGENTS.md`).

## 3. Workflow Discipline
- **Plan-Task-Execute:** On every user request, ALWAYS plan before modifying code:
  1. *Plan First:* Inspect existing code/patterns, analyze requirements/constraints (tenant isolation, 300 LOC cap, strict TS, DRY reuse, `modern-web-guidance` standards), and design the solution.
  2. *Create Task List:* Emit an explicit, structured task checklist (`- [ ]`) decomposing the work into discrete, verifiable phases.
  3. *Execute & Verify Iteratively:* Execute step-by-step against the checklist, update progress (`- [x]`), apply surgical changes, and verify (typecheck/lint/test) after each step before declaring completion.
- **Strict TDD Protocol:** For bug fixes, services, use-cases, repositories, and shared helpers: Red → Green → Refactor, with the failing run recorded in the PR body (`mms-tdd.md` §1–§2; advisory pairing check `pnpm run check:tdd-pairing`).
- **Adversarial Loophole Audit:** Prior to completion, execute structured 4-vector adversarial review (edge cases, failure modes, security/multi-tenancy, concurrency) and deliver markdown audit report (`mms-completion-review.md` §4).
- **Standards Mirroring (always):** Any edit to a canonical rule or skill must be mirrored to every applicable supported agent tree in the same change — `.agent/`, `.cursor/`, `.claude/`, `.dsh/`, and GitHub Copilot (`.github/instructions/` + `.github/skills/`) — by running `bash .agent/scripts/sync-all.sh`, then `node scripts/verify-rules-integrity.mjs`. Workflow mirrors follow their defined targets. Never hand-edit a generated mirror; CI fails on drift.
- **Execution:** Surgical diffs only. Zero filler prose. Never commit unless explicitly asked to commit; never push to remote under any circumstance unless explicitly instructed by the user. Always run full local CI (`pnpm ci:local`) and confirm 100% clean pass before committing.
