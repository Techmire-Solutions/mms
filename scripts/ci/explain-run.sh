#!/usr/bin/env bash
# Explain a failed GitHub Actions run and print the command that reproduces it locally.
#
# Usage: pnpm ci:explain [run-id]        (defaults to the latest CI run)
# Requires the GitHub CLI (`gh auth login`). Read-only.
set -euo pipefail

if ! command -v gh >/dev/null 2>&1; then
  echo "gh CLI not found — install it (https://cli.github.com) to use ci:explain." >&2
  exit 2
fi
if ! gh auth status >/dev/null 2>&1; then
  echo "gh is not authenticated — run 'gh auth login'." >&2
  exit 2
fi

RUN_ID="${1:-}"
if [[ -z "$RUN_ID" ]]; then
  RUN_ID="$(gh run list --workflow ci.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
fi

WORKFLOW_NAME="$(gh run view "$RUN_ID" --json displayTitle,headBranch,conclusion --jq '.displayTitle')"
BRANCH="$(gh run view "$RUN_ID" --json headBranch --jq '.headBranch')"
CONCLUSION="$(gh run view "$RUN_ID" --json conclusion --jq '.conclusion')"

echo "Run ${RUN_ID}: ${WORKFLOW_NAME} (${BRANCH}) — ${CONCLUSION}"

if [[ "$CONCLUSION" != "failure" ]]; then
  echo "No failed jobs to explain."
  exit 0
fi

FAILED="$(gh run view "$RUN_ID" --json jobs \
  --jq '.jobs[] | select(.conclusion == "failure") | [.name, .databaseId] | @tsv')"

if [[ -z "$FAILED" ]]; then
  echo "The run failed but no failed job was reported (try: gh run view ${RUN_ID})."
  exit 0
fi

echo ""
echo "Failed jobs:"
while IFS=$'\t' read -r NAME JOB_ID; do
  [[ -z "$NAME" ]] && continue
  echo "  ✗ ${NAME}"
  case "$NAME" in
    *"Frontend Tests"*|*"Frontend Coverage"*|*"Typecheck"*|*"Ratchets"*|*"Module Package"*|*"Build & Release"*)
      CMD="pnpm ci:local" ;;
    *"Backend Unit"*|*"Backend Coverage"*)
      CMD="pnpm ci:local" ;;
    *"Backend DB"*|*"RLS"*)
      CMD="pnpm ci:local --with-db" ;;
    *"e2e"*)
      CMD="pnpm ci:local --with-e2e" ;;
    "Secret Scan")
      CMD="cloud-only (gitleaks full history) — no local equivalent" ;;
    "Dependency Review")
      CMD="cloud-only (PR dependency diff) — no local equivalent" ;;
    *)
      CMD="pnpm ci:local" ;;
  esac
  echo "      reproduce: ${CMD}"
  echo "      logs:      gh run view --job ${JOB_ID} --log-failed | tail -60"
done <<< "$FAILED"

echo ""
echo "Tip: run 'pnpm ci:local' before pushing — it now mirrors CI's deterministic jobs"
echo "(coverage gates included). Use '--offline' to skip the dependency audit."
