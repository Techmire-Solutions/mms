# Archived Git work (single source of truth)

**This file is the SSOT for every ref removed from this repository during the
2026-12-11 cleanup.** If a branch or stash is missing, it is listed here — do not
look for a second inventory elsewhere.

Each removed ref was preserved as an annotated tag under `archive/` **before**
deletion, and the tags are pushed to `origin`, so the work survives a fresh clone
and is protected from `git gc`.

## Recovering work

```bash
git fetch --tags origin                 # tags live on origin (already pushed)

git stash apply archive/stash-3-on-feathasanat-ui-modals-idempotency-and-contract-validation
git checkout -b my-branch archive/branch-perf-per-route-module-hosts
git show --stat archive/wt-pr-extraction
```

## Archive inventory (14 refs)

### Branches removed

| Tag | Commit | Subject | Size |
| --- | --- | --- | --- |
| `archive/branch-docs-perf-dead-ends` | `f60649307` | docs(perf): record three measured dead ends on the boot path | 1 file, +18 |
| `archive/branch-perf-per-route-module-hosts` | `e5fdc7fed` | docs(perf): record the per-route host binding result and the remaining byte budget | 2 files, +19/−7 |
| `archive/branch-perf-reserve-widget-tier-height-clean` | `979d7f520` | test(dashboard): type the insight-toggle fixture as the real CustomWidget | 1 file, +5/−3 |

`perf/per-route-module-hosts` belonged to PR #571, which was **closed, not merged**;
its commits were absent from `main`. `fix/a11y-deferred-rail-settle` (#588) was
merged, so its local ref was deleted without an archive tag.

### Stashes removed

| Tag | Commit | Origin | Size |
| --- | --- | --- | --- |
| `archive/stash-0-wip-on-main-81747f00a-fixauth-gate-apiauthme-session-probe-o` | `7820d315f` | WIP on main (auth session probe) | 8 files, +376/−65 |
| `archive/stash-1-on-feathasanat-ui-modals-idempotency-and-contract-validation` | `824f0798a` | wip-attendance-sessions-import-review | 44 files, +1252/−341 |
| `archive/stash-2-on-feathasanat-ui-modals-idempotency-and-contract-validation` | `3f9a26492` | wip-dsh-audit | 39 files, +750/−191 |
| `archive/stash-3-on-feathasanat-ui-modals-idempotency-and-contract-validation` | `81b0218c1` | wip-external-agents | 46 files, +1317/−343 |
| `archive/stash-4-on-fixdeploy-systemctl-timeout-and-spool-cleanup-pre-recover` | `2bc048fa8` | pre-recover-external | 2 files, +70/−20 |
| `archive/stash-5-on-featsessions-delivery-integrity-wip-sessions-delivery-int` | `cfe24f0a2` | wip-sessions-delivery-integrity | 38 files, +971/−286 |
| `archive/stash-6-on-main-local-sessions-changes-before-pull` | `1c3279667` | local sessions changes before pull | 30 files, +597/−73 |
| `archive/stash-7-on-fixe2e-session-drawer-and-system-tag-sort-user-wip-toolba` | `86376f875` | user-wip-toolbar-latest | 19 files, +260/−31 |
| `archive/stash-8-on-fixe2e-session-drawer-and-system-tag-sort-user-wip-toolba` | `582b441ad` | user-wip-toolbar | 12 files, +72/−23 |
| `archive/stash-9-on-main-wip-work-toolbar-ui` | `e440cb555` | wip-work-toolbar-ui | 21 files, +277/−51 |

Tag names are long by design — they encode the originating branch, so the table above
lists every one exactly as `git` stores it (copy-paste ready). `git tag -l 'archive/*'`
lists them all.)

### Scratch worktree

| Tag | Commit | Subject |
| --- | --- | --- |
| `archive/wt-pr-extraction` | `407763a00` | fix(ci): flush act inside StudentCardTemplateEditor waitFor and cap module test concurrency |

This was the detached HEAD of the Antigravity scratch worktree
(`…/brain/7cdad282-…/scratch/wt-pr`). It held **32 commits** of the tenant
module-extraction lineage that were reachable from **no branch**. Superseded on
`main` — every module it extracted (`iam`, `analytics`, `accounting`,
`obligations`, `question-bank`, `notifications`, `examinations`) exists there — but
kept because it was the only copy.

## Why these are tags, not branches

A tag is the correct Git primitive for "preserve, do not develop": it never
appears in `git branch`, cannot be committed to by accident, and keeps the ref
reachable so `git gc` never prunes it. Deleting the *branch* while keeping a
*tag* is the reversible half of the operation.

## Rules for future cleanup

1. **Archive before deleting.** Tag the exact commit first, then delete the ref.
2. **Push archive tags.** A local-only tag dies with the clone.
3. **Never prune by "not on main" alone.** `stash@{0}` above was WIP on an old
   `main` commit — reachability from `main` is not evidence that work is unwanted.
4. **Record every removal in this file.** It is the SSOT; a removal that is not
   listed here did not happen.
