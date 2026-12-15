#!/usr/bin/env bash
# Local CI — a faithful predictor of the deterministic jobs in .github/workflows/ci.yml.
#
# Usage: bash scripts/ci/local-ci.sh [--fast] [--full] [--with-db] [--with-e2e]
#                                    [--with-lighthouse] [--allow-node-mismatch] [--offline]
#                                    [--skip-if-stamped]
#
#   (default, parity)  Full-scope mirrors CI: frozen install, shared build, every gate,
#                      full typecheck/lint, full unit suites WITH coverage, production
#                      build + bundle/PWA/deploy-artifact budgets, dependency audit.
#   --fast             Iteration mode: affected typecheck, changed-file lint, changed
#                      unit tests. NOT a pre-push substitute (no coverage/build).
#   --full             Parity + DB integration + RLS + Playwright + Lighthouse.
#   --with-db          DB integration + RLS when the backend_db bucket changed.
#   --with-e2e         Playwright when the e2e bucket changed.
#   --with-lighthouse  Lighthouse CI (mobile + desktop).
#   --offline          Skip network checks (dependency audit); recorded as skipped.
#   --allow-node-mismatch  Proceed when the Node major differs from .nvmrc (parity only).
#
# Path buckets and test scope are parsed from the workflow by scripts/ci/ci-plan.mjs,
# so a CI filter change cannot silently desynchronise local scope.
# Bash 3.2 compatible (macOS /bin/bash). Escape: SKIP_LOCAL_CI=1
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

FAST=0
FULL=0
WITH_DB=0
WITH_E2E=0
WITH_LIGHTHOUSE=0
ALLOW_NODE_MISMATCH=0
OFFLINE=0
SKIP_IF_STAMPED=0
for arg in "$@"; do
  case "$arg" in
    --fast) FAST=1 ;;
    --full) FULL=1 ;;
    --with-db) WITH_DB=1 ;;
    --with-e2e) WITH_E2E=1 ;;
    --with-lighthouse) WITH_LIGHTHOUSE=1 ;;
    --allow-node-mismatch) ALLOW_NODE_MISMATCH=1 ;;
    --offline) OFFLINE=1 ;;
    --skip-if-stamped) SKIP_IF_STAMPED=1 ;;
    --) ;;
    -h|--help)
      sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) echo "Unknown flag: $arg (try --help)" >&2; exit 2 ;;
  esac
done

if [[ "$FAST" -eq 1 && "$FULL" -eq 1 ]]; then
  echo "--fast and --full are mutually exclusive." >&2
  exit 2
fi
if [[ "$FULL" -eq 1 ]]; then
  WITH_DB=1
  WITH_E2E=1
  WITH_LIGHTHOUSE=1
fi
PARITY=$((1 - FAST))
START_TIME=$SECONDS

RAN=""
SKIPPED=""
note_ran() { RAN="${RAN:+$RAN }$1"; }
note_skip() { SKIPPED="${SKIPPED:+$SKIPPED }$1"; }
# Runs a REQUIRED step so a failing gate fails the run. A bare `cmd && note_ran`
# is exempt from `set -e` (bash ignores failures inside && lists), which let a
# broken module suite or gate end with "Local CI passed." and a green exit code.
run_required() {
  local label="$1"
  shift
  if ! "$@"; then
    echo "✗ ${label} failed — see output above" >&2
    exit 1
  fi
  note_ran "$label"
}

resolve_base() {
  local base="" ref
  for ref in origin/main main master; do
    if [[ -z "$base" ]] && git rev-parse --verify --quiet "$ref" >/dev/null; then
      base="$(git merge-base HEAD "$ref" 2>/dev/null || true)"
    fi
  done
  if [[ -z "$base" ]]; then
    base="$(git rev-parse HEAD~1 2>/dev/null || git rev-parse HEAD)"
  fi
  printf '%s\n' "$base"
}

# stdin: paths. Args: [[ == ]] patterns (* matches across '/').
paths_match() {
  local f p
  while IFS= read -r f || [[ -n "$f" ]]; do
    [[ -z "$f" ]] && continue
    for p in "$@"; do
      [[ "$f" == $p ]] && return 0
    done
  done
  return 1
}

echo "=================================================="
echo "MMS local CI (parity=$PARITY)"
echo "=================================================="

BASE="$(resolve_base)"
CHANGED_TEXT="$( (git diff --name-only "$BASE"...HEAD 2>/dev/null || true; git diff --cached --name-only 2>/dev/null || true; git diff --name-only "$BASE" 2>/dev/null || true; git diff --name-only 2>/dev/null || true; git ls-files --others --exclude-standard 2>/dev/null || true) | sed '/^$/d' | sort -u )"
CHANGED_COUNT=0
[[ -n "$CHANGED_TEXT" ]] && CHANGED_COUNT="$(printf '%s\n' "$CHANGED_TEXT" | grep -c . || true)"
echo "Diff base: $BASE ($CHANGED_COUNT paths)"

# ── Scope from the workflow (single source of truth) ────────────────────────
EVENT="${MMS_CI_EVENT:-pull_request}"
PLAN_LINE="$(printf '%s\n' "$CHANGED_TEXT" | node scripts/ci/ci-plan.mjs --event "$EVENT" --format lines)"
read -r CI_SCOPE NEED_FE NEED_BE_UNIT NEED_BE_DB NEED_E2E <<< "$PLAN_LINE"
if [[ "$FULL" -eq 1 ]]; then
  CI_SCOPE=full
  NEED_FE=1
  NEED_BE_UNIT=1
  NEED_BE_DB=1
  NEED_E2E=1
fi
STAMP_FILE="$(git rev-parse --git-path ci-local.stamp)"
STAMP_BUCKETS="${NEED_FE},${NEED_BE_UNIT},${NEED_BE_DB},${NEED_E2E}"
if [[ "$SKIP_IF_STAMPED" -eq 1 && "$PARITY" -eq 1 ]]; then
  if printf '%s\n' "$CHANGED_TEXT" | node scripts/ci/local-ci-stamp.mjs check \
    --stamp "$STAMP_FILE" --root "$ROOT" --base "$BASE" --scope "$CI_SCOPE" --buckets "$STAMP_BUCKETS" \
    --parity "$PARITY" --with-db "$WITH_DB" --with-e2e "$WITH_E2E" --with-lh "$WITH_LIGHTHOUSE" \
    --need-audit "$((1 - OFFLINE))"; then
    echo "✅ Local CI stamp matched current tree — skipping duplicate run."
    exit 0
  fi
fi

# ── Environment preflight ────────────────────────────────────────────────────
EXPECTED_NODE="$(tr -d '[:space:]' < .nvmrc)"
EXPECTED_PNPM="$(node -e 'process.stdout.write(require("./package.json").packageManager.replace(/^pnpm@/, ""))')"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
PNPM_VERSION="$(pnpm -v)"
echo "Runtime: node v${NODE_MAJOR} (nvmrc ${EXPECTED_NODE}) · pnpm ${PNPM_VERSION} (packageManager ${EXPECTED_PNPM})"

if [[ "$PNPM_VERSION" != "$EXPECTED_PNPM" ]]; then
  echo "✗ pnpm ${PNPM_VERSION} != packageManager ${EXPECTED_PNPM} — CI installs ${EXPECTED_PNPM}." >&2
  echo "  Fix: corepack enable && corepack prepare pnpm@${EXPECTED_PNPM} --activate" >&2
  exit 1
fi
if [[ "$NODE_MAJOR" != "$EXPECTED_NODE" ]]; then
  if [[ "$PARITY" -eq 1 && "$ALLOW_NODE_MISMATCH" -ne 1 ]]; then
    echo "✗ node v${NODE_MAJOR} != .nvmrc ${EXPECTED_NODE} — CI and deploy run Node ${EXPECTED_NODE}." >&2
    echo "  Fix: nvm use  (or pass --allow-node-mismatch to accept a non-parity run)" >&2
    exit 1
  fi
  echo "⚠ node v${NODE_MAJOR} != .nvmrc ${EXPECTED_NODE} — CI runs Node ${EXPECTED_NODE}; results may differ."
  note_skip "node-mismatch(v${NODE_MAJOR}!=${EXPECTED_NODE})"
fi

DEPS_CHANGED=0
if [[ ! -f node_modules/.modules.yaml ]] || paths_match 'package.json' '**/package.json' 'pnpm-lock.yaml' 'pnpm-workspace.yaml' '.nvmrc' <<< "$CHANGED_TEXT"; then
  DEPS_CHANGED=1
fi

if [[ "$PARITY" -eq 1 ]]; then
  if [[ "$DEPS_CHANGED" -eq 1 ]]; then
    # CI installs with --frozen-lockfile; a stale lockfile must fail here, not on GitHub.
    run_required "install-frozen-lockfile" pnpm install --frozen-lockfile --prefer-offline
  else
    note_skip "install-frozen-lockfile(deps-unchanged)"
  fi
fi

echo "Scope: ${CI_SCOPE} (CI test_scope) · buckets frontend=${NEED_FE} backend_unit=${NEED_BE_UNIT} backend_db=${NEED_BE_DB} e2e=${NEED_E2E}"

# Match CI_SCOPE when running parity so leaf app/module PRs do not pay full-repo scans locally.
if [[ "$PARITY" -eq 1 && "$CI_SCOPE" == "full" ]]; then
  MMS_CI_SCOPE=full
else
  MMS_CI_SCOPE=affected
fi
export MMS_CI_SCOPE MMS_CI_BASE="$BASE" MMS_CI_CHANGED="$CHANGED_TEXT"

# ── Dependency audit (CI: typecheck-lint) ───────────────────────────────────
if [[ "$PARITY" -eq 1 ]]; then
  if [[ "$OFFLINE" -eq 1 ]]; then
    note_skip "dependency-audit(offline)"
  elif [[ "$DEPS_CHANGED" -eq 0 ]]; then
    note_skip "dependency-audit(deps-unchanged)"
  else
    echo ""
    echo "Phase 0: dependency audit (high/critical)"
    if ! (pnpm audit --audit-level=high || (sleep 30 && pnpm audit --audit-level=high)); then
      echo "✗ dependency audit found a high/critical advisory" >&2
      exit 1
    fi
    note_ran "dependency-audit"
  fi
fi

# ── Build workspace libraries (CI: setup-mms build-shared) ──────────────────
# Apps and tests resolve @mms/contracts, @mms/db, @mms/be-core and module backend
# audiences through dist/. Without this, local suites can run against stale output.
if [[ "$PARITY" -eq 1 ]]; then
  echo ""
  echo "Phase 0b: build workspace libraries"
  run_required "build-shared" \
    pnpm exec turbo run build --filter='./packages/*' --filter='./packages/modules/*'
fi

echo ""
echo "Phase A: quality gates (pre-pr-review.sh)"
bash .agent/skills/mms-code-review/scripts/pre-pr-review.sh
note_ran "gates"
# Clear potentially huge path list from child env before Prettier/Turbo/Vitest (macOS ARG_MAX stack headroom).
unset MMS_CI_CHANGED

# Mirrors CI `pnpm format:check`. --end-of-line auto: Windows autocrlf checkouts are
# CRLF on disk but committed as LF, so the configured "lf" would flag every file.
echo ""
echo "Phase A2: formatting (Prettier)"
PRETTIER_BIN="$ROOT/node_modules/.bin/prettier"
if [[ "$PARITY" -eq 1 && "$CI_SCOPE" == "full" ]]; then
  "$PRETTIER_BIN" --check --end-of-line auto .
  note_ran "prettier"
else
  FORMAT_FILES=()
  while IFS= read -r f; do
    [[ -n "$f" && -f "$f" ]] && FORMAT_FILES+=("$f")
  done <<< "$CHANGED_TEXT"
  if [[ "${#FORMAT_FILES[@]}" -gt 0 ]]; then
    # Chunk args to avoid Windows command line length limits (8191 chars)
    CHUNK_SIZE=40
    for ((i=0; i<${#FORMAT_FILES[@]}; i+=CHUNK_SIZE)); do
      "$PRETTIER_BIN" --check --end-of-line auto --ignore-unknown "${FORMAT_FILES[@]:i:CHUNK_SIZE}"
    done
    note_ran "prettier"
  else
    note_skip "prettier(no-changes)"
  fi
fi

echo ""
echo "Phase B: structural gates"
run_required "module-boundaries" pnpm run check:module-boundaries
run_required "topology" pnpm run check:topology
run_required "web-app-isolation" pnpm run check:web-app-isolation
run_required "package-boundaries" pnpm run check:package-boundaries
run_required "routes-inventory" pnpm run check:routes-inventory
run_required "module-exports" pnpm run check:module-exports
run_required "transfer-ssot" pnpm run check:transfer-ssot
if [[ "$NEED_FE" -eq 1 || "$NEED_BE_UNIT" -eq 1 ]]; then
  if [[ "$PARITY" -eq 1 && "$CI_SCOPE" == "full" ]]; then
    run_required "modules-test" pnpm exec turbo run test --concurrency=4 --filter="./packages/modules/*"
  else
    run_required "modules-test" env TURBO_SCM_BASE="$BASE" \
      pnpm exec turbo run test --concurrency=4 --filter="./packages/modules/*" --affected
  fi
fi

# Usage: run_vitest <pnpm filter> <full-run trigger globs...>  (fast mode only)
run_vitest() {
  local filter="$1"; shift
  if paths_match "$@" <<< "$CHANGED_TEXT"; then
    pnpm --filter "$filter" exec vitest run
  else
    pnpm --filter "$filter" exec vitest run --changed "$BASE" --passWithNoTests
  fi
}

# Changed-file coverage mirrors the CI PR path: collect coverage for touched files,
# then enforce the per-app floor (frontend 60, backend 55) on the delta.
run_changed_coverage() {
  local app="$1" filter="$2" min="$3" root="apps/$1/src"
  rm -rf "apps/${app}/coverage-changed"
  run_required "${app}-changed-coverage" \
    pnpm --filter "$filter" exec vitest run \
      --changed "$BASE" --passWithNoTests \
      --coverage --coverage.reporter=json \
      --coverage.reportsDirectory=coverage-changed \
      --coverage.thresholds.lines=0 --coverage.thresholds.statements=0 \
      --coverage.thresholds.functions=0 --coverage.thresholds.branches=0
  run_required "${app}-changed-coverage-gate" \
    node scripts/ci/check-changed-coverage.mjs \
      --coverage "apps/${app}/coverage-changed" --root "$root" --base "$BASE" --min "$min"
}

echo ""
echo "Phase C: unit tests (${CI_SCOPE} scope)"
# CI sets CI=true for every runner; the vitest configs switch pool/maxWorkers on it.
if [[ "$PARITY" -eq 1 ]]; then
  export CI=true
fi

if [[ "$PARITY" -eq 1 && "$CI_SCOPE" == "full" ]]; then
  if [[ "$NEED_FE" -eq 1 ]]; then
    run_required "ui-fe-core-test" pnpm exec turbo run test --filter=@mms/ui --filter=@mms/fe-core
    # CI: test-frontend-coverage (thresholds from each app's vitest.config.ts).
    run_required "tenant-web-coverage" pnpm --filter mms-tenant-web exec vitest run --coverage
    run_required "platform-web-coverage" pnpm --filter mms-platform-web exec vitest run --coverage
  else
    note_skip "frontend-tests(bucket-unchanged)"
  fi
  if [[ "$NEED_BE_UNIT" -eq 1 ]]; then
    run_required "db-be-core-test" pnpm exec turbo run test --filter=@mms/db --filter=@mms/be-core
    run_required "contracts-coverage" pnpm --filter @mms/contracts run test:coverage
    # CI: test-backend-coverage (thresholds from apps/api/vitest.config.ts).
    run_required "api-coverage" pnpm --filter mms-api exec vitest run --coverage
  else
    note_skip "backend-tests(bucket-unchanged)"
  fi
elif [[ "$PARITY" -eq 1 ]]; then
  if [[ "$NEED_FE" -eq 1 ]]; then
    note_skip "ui+fe-core(full_tests-unchanged)"
    if paths_match 'apps/tenant-web/**' 'packages/modules/**' <<< "$CHANGED_TEXT"; then
      run_changed_coverage tenant-web mms-tenant-web 60
    else
      note_skip "tenant-web-changed-coverage(app-unchanged)"
    fi
    if paths_match 'apps/platform-web/**' 'packages/modules/**' <<< "$CHANGED_TEXT"; then
      run_changed_coverage platform-web mms-platform-web 60
    else
      note_skip "platform-web-changed-coverage(app-unchanged)"
    fi
  else
    note_skip "frontend-tests(bucket-unchanged)"
  fi
  if [[ "$NEED_BE_UNIT" -eq 1 ]]; then
    note_skip "db+be-core(full_tests-unchanged)"
    rm -rf apps/api/coverage-changed
    run_required "api-changed-coverage" \
      pnpm --filter mms-api exec vitest run \
        --changed "$BASE" --passWithNoTests \
        --coverage --coverage.reporter=json \
        --coverage.reportsDirectory=coverage-changed \
        --coverage.thresholds.lines=0 --coverage.thresholds.statements=0 \
        --coverage.thresholds.functions=0 --coverage.thresholds.branches=0
    run_required "api-changed-coverage-gate" \
      node scripts/ci/check-changed-coverage.mjs \
        --coverage apps/api/coverage-changed --root apps/api/src --base "$BASE" --min 55
  else
    note_skip "backend-tests(bucket-unchanged)"
  fi
else
  # --fast: affected-only iteration path (not a pre-push substitute).
  if [[ "$NEED_FE" -eq 1 ]]; then
    run_vitest mms-tenant-web 'packages/contracts/*' 'apps/tenant-web/vite*.config.ts' 'apps/tenant-web/src/test/*'
    note_ran "frontend-vitest"
    run_vitest mms-platform-web 'packages/contracts/*' 'apps/platform-web/vite*.config.ts' 'apps/platform-web/src/test/*'
    note_ran "platform-vitest"
    run_required "ui-test" pnpm --filter @mms/ui test
    run_required "fe-core-test" pnpm --filter @mms/fe-core test
  else
    note_skip "frontend-vitest"
  fi
  if [[ "$NEED_BE_UNIT" -eq 1 ]]; then
    run_vitest @mms/contracts 'packages/contracts/vitest.config.ts'
    note_ran "shared-test"
    run_vitest mms-api 'packages/contracts/*' 'apps/api/vitest.config.ts'
    note_ran "backend-vitest"
    run_required "db-test" pnpm --filter @mms/db test
    run_required "be-core-test" pnpm --filter @mms/be-core test
  else
    note_skip "shared+backend-unit"
  fi
fi

if [[ "$PARITY" -eq 1 ]]; then
  echo ""
  echo "Phase D: production build & budgets (CI: build job)"
  run_required "build" pnpm build
  run_required "check:bundle" pnpm run check:bundle
  run_required "check:boot-closure" pnpm run check:boot-closure
  run_required "check:pwa" pnpm run check:pwa
  run_required "check:deploy-artifact" pnpm run check:deploy-artifact
  run_required "check:production-serving-parity" pnpm run check:production-serving-parity
  note_skip "package-dist(main-only: scripts/ci/package-dist.sh)"
  note_skip "attest-release-provenance(cloud-only)"
else
  note_skip "build+bundle+pwa+deploy-artifact(pass-without--fast)"
fi

# Lighthouse CI (mobile + desktop) — runs with --full/--with-lighthouse (reusing its build).
if [[ "$WITH_LIGHTHOUSE" -eq 1 ]]; then
  echo ""
  echo "Phase G: Lighthouse CI (mobile + desktop)"
  if [[ "$PARITY" -ne 1 ]]; then
    pnpm --filter mms-tenant-web build
  fi
  # Clean up stale results from a previous local run (the `mv` below would
  # otherwise fail once .lighthouseci-mobile/.lighthouseci-desktop exist).
  rm -rf .lighthouseci .lighthouseci-mobile .lighthouseci-desktop
  npx --yes @lhci/cli@0.14.0 autorun --config=./lighthouserc.cjs
  if [ -d .lighthouseci ]; then mv .lighthouseci .lighthouseci-mobile; fi
  npx --yes @lhci/cli@0.14.0 autorun --config=./lighthouserc.desktop.cjs
  if [ -d .lighthouseci ]; then mv .lighthouseci .lighthouseci-desktop; fi
  node scripts/perf/format-lhci-comment.cjs
  note_ran "lighthouse"
else
  note_skip "lighthouse(pass--with-lighthouse)"
fi

postgres_ready() {
  if command -v pg_isready >/dev/null 2>&1 && pg_isready -q 2>/dev/null; then
    return 0
  fi
  node -e 'const net=require("node:net"),s=net.connect(Number(process.env.PGPORT||5432),process.env.PGHOST||"127.0.0.1",()=>{s.end();process.exit(0)});s.on("error",()=>process.exit(1));setTimeout(()=>process.exit(1),1500);' 2>/dev/null
}

if [[ "$WITH_DB" -eq 1 && "$NEED_BE_DB" -eq 1 ]]; then
  if postgres_ready; then
    echo ""
    echo "Phase E: backend DB + RLS (--with-db)"
    pnpm --filter mms-api run db:migrate
    for mod_dir in packages/modules/*/; do
      [[ -f "${mod_dir}vitest.db.config.ts" ]] || continue
      mod_slice="$(basename "$mod_dir")"
      # A module may ship the config before it has any suite of its own (platform,
      # tasks today); vitest exits 1 on "No test files found", aborting the phase.
      if ! find "${mod_dir}src/backend/__tests__/db-integration" -name '*.integration.test.ts' 2>/dev/null | grep -q .; then
        continue
      fi
      if ! grep -Fq "packages/modules/${mod_slice}/" apps/api/vitest.db.config.ts; then
        pnpm --filter "@mms/mod-${mod_slice}" run test:db
      fi
    done
    # Mirrors CI test-backend-db (real Postgres, coverage ratchets per domain).
    pnpm --filter @mms/mod-accounting run test:db:coverage:finance
    pnpm --filter mms-api run test:db:coverage
    node scripts/ci/check-session-coverage.mjs --coverage apps/api/coverage-sessions-db
    pnpm --filter mms-api run test:db:coverage:enrollments
    node scripts/ci/check-enrollment-coverage.mjs --coverage apps/api/coverage-enrollments-db
    pnpm --filter mms-api run test:db:coverage:attendance
    node scripts/ci/check-attendance-coverage.mjs --coverage apps/api/coverage-attendance-db
    pnpm --filter mms-api run test:db:coverage:examinations
    node scripts/ci/check-examinations-coverage.mjs --coverage apps/api/coverage-examinations-db
    node scripts/ci/check-db-test-hygiene.mjs
    node scripts/ci/check-db-test-manifest.mjs
    pnpm --filter mms-api run test:db:concurrency
    pnpm --filter mms-api run test:db:coverage:finance
    node scripts/ci/check-finance-coverage.mjs --coverage apps/api/coverage-finance-db --coverage packages/modules/accounting/coverage-finance-db
    pnpm run check:accounting-coverage
    # CI: test-backend-rls (non-bypass role) — matches test-backend-rls in ci.yml.
    RLS_INFO="$(node scripts/ci/rls-env.mjs)"
    {
      IFS= read -r BASE_DB_URL
      IFS= read -r CANDIDATE_RLS_URL
      IFS= read -r EXPLICIT_RLS_URL
    } <<< "$RLS_INFO"
    RLS_PASSWORD="${MMS_DB_PASSWORD:-mms_app_test}"
    RLS_TEST_DB_URL="$BASE_DB_URL"
    if [[ "$EXPLICIT_RLS_URL" == "1" ]]; then
      RLS_TEST_DB_URL="$CANDIDATE_RLS_URL"
    else
      ROLE_STATE="$(cd packages/db && CHECK_DB_URL="$BASE_DB_URL" node --input-type=module -e '
        import pg from "pg";
        const c = new pg.Client({ connectionString: process.env.CHECK_DB_URL });
        await c.connect();
        try {
          const { rows } = await c.query(
            "SELECT r.rolsuper OR r.rolbypassrls AS bypasses FROM pg_roles r WHERE r.rolname = current_user",
          );
          process.stdout.write(rows[0] && !rows[0].bypasses ? "non-bypass" : "bypass");
        } finally {
          await c.end();
        }
      ')"
      if [[ "$ROLE_STATE" == "bypass" ]]; then
        ADMIN_DATABASE_URL="$BASE_DB_URL" MMS_DB_PASSWORD="$RLS_PASSWORD" \
          pnpm --filter @mms/db exec node src/scripts/provisionRlsRole.ts
        RLS_TEST_DB_URL="$CANDIDATE_RLS_URL"
      fi
    fi
    DATABASE_URL="$RLS_TEST_DB_URL" MMS_DB_ROLE_ENFORCEMENT=strict pnpm --filter mms-api run test:rls
    note_ran "backend-db+rls"
  else
    echo "SKIP backend-db: Postgres not ready (pg_isready)."
    note_skip "backend-db(no-postgres)"
  fi
elif [[ "$WITH_DB" -eq 1 ]]; then
  note_skip "backend-db(paths-unchanged)"
else
  note_skip "backend-db(pass--with-db)"
fi

if [[ "$WITH_E2E" -eq 1 && "$NEED_E2E" -eq 1 ]]; then
  echo ""
  echo "Phase F: Playwright (--with-e2e)"
  pnpm test:e2e
  note_ran "e2e"
elif [[ "$WITH_E2E" -eq 1 ]]; then
  note_skip "e2e(paths-unchanged)"
else
  note_skip "e2e(pass--with-e2e)"
fi

note_skip "workflow-lint(cloud-only: actionlint + zizmor)"
note_skip "dependency-review(cloud-only: PR diff API)"

RUNTIME=$((SECONDS - START_TIME))
echo ""
echo "=================================================="
echo "Local CI summary (parity=$PARITY, ci-scope=${CI_SCOPE}, local=${MMS_CI_SCOPE}, ${RUNTIME}s)"
echo "  ran:     ${RAN:-none}"
echo "  skipped: ${SKIPPED:-none}"
echo "=================================================="
if [[ "$PARITY" -eq 0 ]]; then
  echo "⚠ --fast skipped coverage, build and dependency audit — run 'pnpm ci:local' before pushing."
fi
if [[ "$PARITY" -eq 1 ]]; then
  printf '%s\n' "$CHANGED_TEXT" | node scripts/ci/local-ci-stamp.mjs write \
    --stamp "$STAMP_FILE" --root "$ROOT" --base "$BASE" --scope "$CI_SCOPE" --buckets "$STAMP_BUCKETS" \
    --parity "$PARITY" --with-db "$WITH_DB" --with-e2e "$WITH_E2E" --with-lh "$WITH_LIGHTHOUSE" \
    --audited "$((1 - OFFLINE))"
fi
echo "Local CI passed."
exit 0
