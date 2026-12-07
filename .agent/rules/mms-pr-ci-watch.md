---
trigger: always_on
description: Automatically watch PR CI checks after pushing and fix any failures before re-pushing
---

# PR CI Watch & Auto-Fix

**Workflow skills:** PR CI watch → `mms-ci-ratchets`.

Whenever you push a branch or create/update a Pull Request:

1. **Check PR CI Status:** Run `gh pr checks <pr-number>` (or `gh pr checks`) to monitor the GitHub Actions checks on the pushed PR.
2. **Inspect Failures:** If any check fails, inspect the failing job logs (`gh run view --job <job-id> --log-failed`) or reproduce the failing check locally (e.g., `pnpm typecheck`, `pnpm run check:i18n`, `pnpm lint`, `pnpm test`).
3. **Resolve Merge Conflicts:** If the PR has merge conflicts with the base branch (`main`), fetch the latest base branch (`git fetch origin main`), merge or rebase (`git merge origin/main`), resolve all conflicts cleanly, verify locally, and push.
4. **Fix & Re-Push:** Fix the root cause, verify locally that the failing check now passes, commit the fix with a Conventional Commits message, and re-push to the PR branch.
5. **Repeat Until Green:** Re-check `gh pr checks` after re-pushing until all required checks pass or a non-code external blocker is encountered.
