#!/usr/bin/env bash
# Hetzner deploy — invoked from .github/workflows/deploy.yml over SSH.
# Expects /tmp/mms-dist.tar.gz (and optional .sha256). Pins git to DEPLOY_SHA when set.
set +e

ROOT_DIR="${MMS_DEPLOY_ROOT:-/var/www/mmsv2}"
TARBALL="${MMS_DEPLOY_TARBALL:-/tmp/mms-dist.tar.gz}"
ENV_FILE="${MMS_DEPLOY_ENV:-apps/api/.env}"
LOCK_HASH_FILE="${ROOT_DIR}/.deploy-lock-hash"
APACHE_FP_FILE="${ROOT_DIR}/.deploy-apache-fingerprint"
RELEASES_DIR="${ROOT_DIR}/.deploy-releases"
RELEASE_KEEP="${MMS_DEPLOY_RELEASE_KEEP:-5}"
# Node floor matches package.json engines (>=24.14) and CI (Node 24).
MMS_NODE_MAJOR_MIN="${MMS_NODE_MAJOR_MIN:-24}"

cd "$ROOT_DIR" || { echo "FATAL: cannot cd to ${ROOT_DIR}"; exit 1; }

# shellcheck source=lib/deploy-ports.sh
source "$ROOT_DIR/scripts/lib/deploy-ports.sh"
# shellcheck source=lib/read-env.sh
source "$ROOT_DIR/scripts/lib/read-env.sh"

FAILED_PREFLIGHT_FILE="${ROOT_DIR}/.deploy-preflight-failed"
ENV_BACKUP=""

# A failed preflight used to leave the new `.env` in place. The running
# processes kept the old env, but any restart (including the automated
# rollback's PM2 reload) picked up the new mode and could fail to boot.
# Snapshot the env before merging and restore it on any failed exit.
restore_env_and_cleanup() {
  local status=$?
  trap - EXIT
  if [ "$status" -ne 0 ] && [ -n "$ENV_BACKUP" ] && [ -f "$ENV_BACKUP" ]; then
    if cp -p "$ENV_BACKUP" "$ENV_FILE"; then
      echo "Restored ${ENV_FILE} from the pre-deploy snapshot after a failed deploy."
    else
      echo "ERROR: could not restore ${ENV_FILE} from ${ENV_BACKUP}"
    fi
  fi
  if [ -n "$ENV_BACKUP" ]; then
    rm -f "$ENV_BACKUP"
  fi
  exit "$status"
}
trap restore_env_and_cleanup EXIT
rm -f "$FAILED_PREFLIGHT_FILE"

fail_preflight() {
  touch "$FAILED_PREFLIGHT_FILE" 2>/dev/null || true
  exit 1
}

export GIT_TERMINAL_PROMPT=0

# Pin to the CI-validated SHA when provided; otherwise pull main tip (manual fallback).
# scripts/ci/remote/deploy.sh also checks out DEPLOY_SHA before invoking this script
# so the latest scripts are on disk for the current run. The repo is public, so
# fetches are anonymous.
if [ -n "${DEPLOY_SHA:-}" ]; then
  CURRENT="$(git rev-parse HEAD 2>/dev/null || true)"
  if [ "$CURRENT" != "$DEPLOY_SHA" ]; then
    echo "Checking out DEPLOY_SHA=${DEPLOY_SHA}"
    git fetch --depth=1 origin "${DEPLOY_SHA}" 2>/dev/null \
      || git fetch origin "${DEPLOY_SHA}" 2>/dev/null \
      || git fetch origin 2>/dev/null \
      || true
    if ! git checkout --detach "${DEPLOY_SHA}" 2>/dev/null; then
      echo "WARNING: git checkout ${DEPLOY_SHA} failed or skipped (proceeding with workspace files)"
    fi
  else
    echo "Already at DEPLOY_SHA=${DEPLOY_SHA}"
  fi
else
  echo "WARNING: DEPLOY_SHA unset — falling back to origin/main tip"
  git fetch origin main 2>/dev/null || true
  git reset --hard origin/main 2>/dev/null || true
fi

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1090
  . "$NVM_DIR/nvm.sh"
  nvm use 24 >/dev/null 2>&1 || nvm use stable >/dev/null 2>&1 || true
fi
export PATH="$HOME/.local/share/pnpm:$PATH"
export PUPPETEER_SKIP_DOWNLOAD=true
export CI=true

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
if [ "${NODE_MAJOR}" -lt "${MMS_NODE_MAJOR_MIN}" ] 2>/dev/null; then
  echo "WARNING: Node $(node -v 2>/dev/null || echo unknown) — MMS requires Node >= ${MMS_NODE_MAJOR_MIN} (engines >=24.14)"
fi

if [ ! -f "$ENV_FILE" ] && [ "$ENV_FILE" = "apps/api/.env" ] && [ -f "apps/backend/.env" ]; then
  mkdir -p "$(dirname "$ENV_FILE")"
  if cp -p "apps/backend/.env" "$ENV_FILE"; then
    chmod 600 "$ENV_FILE" 2>/dev/null || true
    echo "Migrated legacy apps/backend/.env → apps/api/.env (original kept as backup)."
  else
    echo "FATAL: failed to migrate apps/backend/.env to ${ENV_FILE}."
    fail_preflight
  fi
fi

# Migrate legacy apps/backend/uploads → apps/api/uploads (non-destructive: only copy missing
# files so any newer uploads in apps/api/uploads win and apps/backend/uploads stays for rollback).
if [ -d "${ROOT_DIR}/apps/backend/uploads" ]; then
  mkdir -p "${ROOT_DIR}/apps/api/uploads"
  if command -v rsync >/dev/null 2>&1; then
    rsync -a --ignore-existing "${ROOT_DIR}/apps/backend/uploads/" "${ROOT_DIR}/apps/api/uploads/" \
      && echo "Synced legacy apps/backend/uploads → apps/api/uploads." \
      || echo "WARNING: failed to sync legacy apps/backend/uploads → apps/api/uploads."
  else
    cp -rn "${ROOT_DIR}/apps/backend/uploads/." "${ROOT_DIR}/apps/api/uploads/" 2>/dev/null \
      && echo "Copied legacy apps/backend/uploads → apps/api/uploads." \
      || echo "WARNING: failed to copy legacy apps/backend/uploads → apps/api/uploads."
  fi
fi

if [ -f scripts/merge-backend-env.sh ] && [ ! -f "$ENV_FILE" ]; then
  echo "FATAL: ${ENV_FILE} is missing — cannot snapshot it before merging."
  fail_preflight
fi

if [ -f "$TARBALL" ]; then
  if [ -f "${TARBALL}.sha256" ]; then
    echo "Verifying tarball checksum..."
    (
      cd "$(dirname "$TARBALL")" || exit 1
      sha256sum -c "$(basename "$TARBALL").sha256"
    ) || {
      echo "FATAL: tarball checksum mismatch"
      exit 1
    }
  fi

  # Retain release tarball for rollback (best-effort).
  mkdir -p "$RELEASES_DIR"
  RELEASE_NAME="${DEPLOY_SHA:-$(date -u +%Y%m%dT%H%M%SZ)}"
  cp -f "$TARBALL" "${RELEASES_DIR}/${RELEASE_NAME}.tar.gz" 2>/dev/null || true
  if [ -f "${TARBALL}.sha256" ]; then
    EXPECTED_HASH="$(awk '{print $1}' "${TARBALL}.sha256")"
    printf '%s  %s\n' "$EXPECTED_HASH" "${RELEASE_NAME}.tar.gz" > "${RELEASES_DIR}/${RELEASE_NAME}.tar.gz.sha256" 2>/dev/null || true
  fi
  # Prune older releases (keep newest N by mtime).
  if [ -d "$RELEASES_DIR" ]; then
    # shellcheck disable=SC2012
    ls -1t "$RELEASES_DIR"/*.tar.gz 2>/dev/null | tail -n "+$((RELEASE_KEEP + 1))" | while read -r old; do
      rm -f "$old" "${old}.sha256" "${old%.tar.gz}.env" 2>/dev/null || true
    done
  fi

  # Check available disk space before extraction
  if command -v df >/dev/null 2>&1; then
    AVAIL_KB="$(df -k "$ROOT_DIR" 2>/dev/null | awk 'NR==2 {print $4}' || echo 9999999)"
    if [ -n "$AVAIL_KB" ] && [ "$AVAIL_KB" -lt 2097152 ] 2>/dev/null; then
      echo "Notice: low disk space (${AVAIL_KB}KB free on ${ROOT_DIR}) — pruning older releases and caches..."
      ls -1t "$RELEASES_DIR"/*.tar.gz 2>/dev/null | tail -n "+3" | while read -r old; do
        rm -f "$old" "${old}.sha256" "${old%.tar.gz}.env" 2>/dev/null || true
      done
      rm -rf /tmp/mms-* /tmp/*.sql* 2>/dev/null || true
    fi
  fi

  echo "Extracting production dist..."
  rm -rf \
    "${ROOT_DIR}/apps/tenant-web/dist" \
    "${ROOT_DIR}/apps/platform-web/dist" \
    "${ROOT_DIR}/apps/api/dist" \
    "${ROOT_DIR}/packages/contracts/dist" \
    "${ROOT_DIR}/packages/db/dist" \
    "${ROOT_DIR}/packages/be-core/dist" \
    "${ROOT_DIR}"/packages/modules/*/dist
  tar xzf "$TARBALL" -C "$ROOT_DIR"
  if [ $? -ne 0 ]; then
    echo "FATAL: tar extract failed"
    exit 1
  fi
  rm -f "$TARBALL" "${TARBALL}.sha256"
else
  echo "No tarball found at ${TARBALL} — checking pre-extracted dist folders..."
  MISSING_DIST=()
  for req_dir in \
    "${ROOT_DIR}/apps/api/dist" \
    "${ROOT_DIR}/apps/tenant-web/dist" \
    "${ROOT_DIR}/apps/platform-web/dist" \
    "${ROOT_DIR}/packages/contracts/dist" \
    "${ROOT_DIR}/packages/db/dist" \
    "${ROOT_DIR}/packages/be-core/dist"; do
    if [ ! -d "$req_dir" ]; then
      MISSING_DIST+=("${req_dir#${ROOT_DIR}/}")
    fi
  done
  for mod_dir in "${ROOT_DIR}"/packages/modules/*/; do
    [ -f "${mod_dir}package.json" ] || continue
    if [ ! -d "${mod_dir}dist" ]; then
      MISSING_DIST+=("${mod_dir#${ROOT_DIR}/}dist")
    fi
  done
  if [ "${#MISSING_DIST[@]}" -gt 0 ]; then
    echo "FATAL: missing pre-built dist directories (${MISSING_DIST[*]}) and no tarball at ${TARBALL}"
    exit 1
  fi
fi

if [ -f scripts/merge-backend-env.sh ]; then
  if [ ! -f "$ENV_FILE" ]; then
    echo "FATAL: ${ENV_FILE} is missing — cannot snapshot it before merging."
    exit 1
  fi
  if ! ENV_BACKUP_TMP="$(mktemp "${ENV_FILE}.pre-deploy.XXXXXX")"; then
    echo "FATAL: could not create a pre-deploy env snapshot."
    exit 1
  fi
  if ! cp -p "$ENV_FILE" "$ENV_BACKUP_TMP"; then
    rm -f "$ENV_BACKUP_TMP"
    echo "FATAL: could not copy ${ENV_FILE} to the pre-deploy snapshot."
    exit 1
  fi
  chmod 600 "$ENV_BACKUP_TMP" 2>/dev/null || true
  # Only arm the trap once the copy is complete; an empty temp file must never
  # overwrite the live env on the failure path.
  ENV_BACKUP="$ENV_BACKUP_TMP"
  bash scripts/merge-backend-env.sh "$ENV_FILE"
else
  echo "WARNING: scripts/merge-backend-env.sh missing — skip env merge"
fi

# Prod install only when lockfile changed (or forced / first deploy).
LOCKFILE="${ROOT_DIR}/pnpm-lock.yaml"
CURRENT_LOCK_HASH=""
if [ -f "$LOCKFILE" ]; then
  CURRENT_LOCK_HASH="$(sha256sum "$LOCKFILE" | awk '{print $1}')"
fi
PREV_LOCK_HASH=""
if [ -f "$LOCK_HASH_FILE" ]; then
  PREV_LOCK_HASH="$(tr -d '[:space:]' < "$LOCK_HASH_FILE")"
fi

if [ "${MMS_FORCE_PNPM_INSTALL:-0}" = "1" ] \
  || [ -z "$CURRENT_LOCK_HASH" ] \
  || [ "$CURRENT_LOCK_HASH" != "$PREV_LOCK_HASH" ]; then
  echo "Running pnpm install --prod --frozen-lockfile (lockfile changed or forced)"
  pnpm install --prod --frozen-lockfile
  if [ $? -ne 0 ]; then
    echo "FATAL: pnpm install --prod failed"
    if [ -f scripts/server-diagnose.sh ]; then
      bash scripts/server-diagnose.sh "$ENV_FILE" || true
    fi
    exit 1
  fi
  echo "Pruning unreferenced packages from pnpm store to free up disk space..."
  pnpm store prune
  if [ -n "$CURRENT_LOCK_HASH" ]; then
    printf '%s\n' "$CURRENT_LOCK_HASH" > "$LOCK_HASH_FILE"
  fi
else
  echo "Skipping pnpm install — pnpm-lock.yaml unchanged (${CURRENT_LOCK_HASH:0:12}…)"
fi

export PORT="$(read_env_var PORT "$MMS_PROD_BACKEND_PORT" "$ENV_FILE")"
export NODE_ENV=production
export MMS_DB_ROLE_ENFORCEMENT="$(read_env_var MMS_DB_ROLE_ENFORCEMENT "strict" "$ENV_FILE")"
assert_production_backend_port "$PORT" "Deploy PORT" || exit 1

# RLS preflight: a role that bypasses row-level security makes every tenant
# policy inert. The check and the mode policy both run before migrations and the
# PM2 reload, so the previous release keeps serving when either fails. `warn`
# and `off` are accepted only with their explicit overrides.
export DATABASE_URL="$(read_env_var DATABASE_URL "" "$ENV_FILE")"
if [ -z "$DATABASE_URL" ]; then
  echo "FATAL: DATABASE_URL is missing from ${ENV_FILE} — cannot verify RLS."
  fail_preflight
fi
if command -v pg_isready >/dev/null 2>&1; then
  for i in $(seq 1 15); do
    if pg_isready -d "$DATABASE_URL" >/dev/null 2>&1; then
      break
    fi
    echo "Waiting for database to accept connections (attempt ${i}/15)..."
    sleep 2
  done
fi
if [ -f "$ROOT_DIR/packages/db/dist/scripts/checkRlsRole.js" ]; then
  echo "Checking database role for RLS enforcement (mode=${MMS_DB_ROLE_ENFORCEMENT})..."
  if ! (cd "$ROOT_DIR/packages/db" && node dist/scripts/checkRlsRole.js); then
    echo "ERROR: RLS preflight failed — database role check exited with error."
    echo "       Ensure PostgreSQL is running, provision mms_app and point DATABASE_URL at it (docs/rls-operations.md),"
    echo "       then redeploy. The running release has NOT been replaced."
    fail_preflight
  fi
elif [ -f "$ROOT_DIR/packages/db/src/scripts/checkRlsRole.ts" ]; then
  echo "Checking database role for RLS enforcement (tsx fallback)..."
  if ! (cd "$ROOT_DIR/packages/db" && node --experimental-strip-types src/scripts/checkRlsRole.ts); then
    echo "ERROR: RLS preflight failed — database role check exited with error."
    echo "       Ensure PostgreSQL is running, provision mms_app and point DATABASE_URL at it (docs/rls-operations.md),"
    echo "       then redeploy. The running release has NOT been replaced."
    fail_preflight
  fi
else
  echo "ERROR: checkRlsRole script not found — cannot verify RLS. Refusing to deploy."
  echo "       The running release has NOT been replaced; restore the @mms/db build and redeploy."
  fail_preflight
fi
if ! node "$ROOT_DIR/scripts/ci/rls-deploy-policy.mjs" \
  --mode "${MMS_DB_ROLE_ENFORCEMENT:-}" \
  --allow-warn "${MMS_ALLOW_RLS_WARN:-0}" \
  --allow-off "${MMS_ALLOW_RLS_OFF:-0}"; then
  echo "ERROR: RLS enforcement policy rejected mode=${MMS_DB_ROLE_ENFORCEMENT}."
  echo "       Provision mms_app and set strict (docs/rls-operations.md), or set the"
  echo "       documented override, then redeploy. The running release has NOT been replaced."
  fail_preflight
fi

mkdir -p "$ROOT_DIR/.logs"
# Legacy vite-preview PM2 app — SPA is served by Fastify from apps/tenant-web/dist apps/platform-web/dist.
pm2 delete mmsv2-frontend 2>/dev/null || true

# Apply schema DDL + data migrations BEFORE swapping the backend over.
#
# initDb() still runs them on startup as a safety net, but doing it here means a
# failing or slow migration fails the deploy while the previous release is still
# serving, instead of taking the API down mid-restart. The runner is idempotent
# (Drizzle tracks applied DDL; data migrations are guarded by an advisory lock
# and a `data_migrations` ledger), so re-running it on boot is harmless.
if [ -f "$ROOT_DIR/apps/api/dist/scripts/migrateDb.js" ]; then
  echo "Applying database migrations (pre-restart)..."
  if ! (cd "$ROOT_DIR/apps/api" && node dist/scripts/migrateDb.js); then
    echo "ERROR: database migration failed — leaving the running release in place"
    exit 1
  fi
  echo "Migrations applied."
else
  echo "Notice: dist/scripts/migrateDb.js not found — migrations will run on backend startup."
fi

# Activate out-of-band search indexes that cannot live in a Drizzle migration
# (CONCURRENTLY is illegal inside a transaction). Runs in the background so a
# first build on a large table never blocks the release; IF NOT EXISTS makes
# repeat deploys cheap. The script is idempotent and logs to .logs/search-indexes.log.
if [ -f "$ROOT_DIR/apps/api/dist/scripts/createIndexConcurrently.js" ]; then
  mkdir -p "$ROOT_DIR/.logs"
  for index_file in \
    "$ROOT_DIR/packages/db/scripts/sql/0197_search_indexes_concurrent.sql" \
    "$ROOT_DIR/packages/db/scripts/sql/0284_message_logs_search_indexes_concurrent.sql"; do
    if [ -f "$index_file" ]; then
      echo "Queueing concurrent index build: $(basename "$index_file")"
      (cd "$ROOT_DIR/apps/api" && nohup node dist/scripts/createIndexConcurrently.js --file "$index_file" \
        >> "$ROOT_DIR/.logs/search-indexes.log" 2>&1 &)
    fi
  done
fi

if command -v pm2 >/dev/null 2>&1; then
  STALE_PM2_APPS="$(pm2 jlist 2>/dev/null | node -e '
    const fs = require("node:fs");
    const root = process.argv[1];
    const expected = {
      "mmsv2-backend": `${root}/apps/api/dist/index.js`,
      "mmsv2-worker": `${root}/apps/api/dist/worker/index.js`,
    };
    try {
      const raw = fs.readFileSync(0, "utf8").trim();
      const idx = raw.indexOf("[");
      if (idx < 0) process.exit(0);
      const list = JSON.parse(raw.slice(idx));
      for (const proc of list) {
        const exp = expected[proc?.name];
        const cur = proc?.pm2_env?.pm_exec_path;
        if (exp && cur && cur !== exp) {
          console.log(proc.name);
        }
      }
    } catch {}
  ' "$ROOT_DIR" 2>/dev/null || true)"
  for app_name in $STALE_PM2_APPS; do
    echo "Recreating PM2 process ${app_name} with updated script path..."
    pm2 delete "$app_name" 2>/dev/null || true
  done
fi

if [ -f "$ROOT_DIR/ecosystem.config.cjs" ]; then
  pm2 startOrReload "$ROOT_DIR/ecosystem.config.cjs" --update-env \
    || {
      pm2 restart mmsv2-backend --update-env 2>/dev/null || true
      pm2 restart mmsv2-worker --update-env 2>/dev/null || true
    }
else
  pm2 restart mmsv2-backend --update-env 2>/dev/null || pm2 restart mmsv2-backend 2>/dev/null || true
  pm2 restart mmsv2-worker --update-env 2>/dev/null || true
fi
pm2 save 2>/dev/null || true

DEPLOY_OK=true

if [ -f scripts/deploy-recover-backend.sh ]; then
  bash scripts/deploy-recover-backend.sh "$ENV_FILE" || {
    echo "ERROR: backend recovery failed"
    DEPLOY_OK=false
    pm2 logs mmsv2-backend --lines 50 --nostream || true
  }
fi

# Migrations were applied above; initDb() re-checks on startup and is idempotent.

APP_DOMAIN_FOR_FP="$(read_env_var MMS_APP_DOMAIN '' "$ENV_FILE")"
if [[ -z "$APP_DOMAIN_FOR_FP" && -n "${MMS_APP_DOMAIN:-}" ]]; then
  APP_DOMAIN_FOR_FP="${MMS_APP_DOMAIN}"
fi

compute_apache_fingerprint() {
  local domain="$1"
  local port="$2"
  local conf_hash="missing"
  local candidate
  for candidate in \
    /etc/apache2/sites-enabled/000-mmsv2.conf \
    /etc/apache2/sites-enabled/mmsv2.conf \
    /etc/apache2/sites-available/000-mmsv2.conf; do
    if [ -f "$candidate" ]; then
      conf_hash="$(sha256sum "$candidate" | awk '{print $1}')"
      break
    fi
  done
  printf '%s|%s|%s\n' "$domain" "$port" "$conf_hash"
}

CURRENT_APACHE_FP="$(compute_apache_fingerprint "$APP_DOMAIN_FOR_FP" "$PORT")"
PREV_APACHE_FP=""
if [ -f "$APACHE_FP_FILE" ]; then
  PREV_APACHE_FP="$(tr -d '\r' < "$APACHE_FP_FILE" | head -1)"
fi

RUN_APACHE=false
if [ "${MMS_FORCE_APACHE:-0}" = "1" ] || [ "$CURRENT_APACHE_FP" != "$PREV_APACHE_FP" ]; then
  RUN_APACHE=true
  echo "Apache config fingerprint changed (or forced) — running isolate/install/fix"
else
  echo "Skipping Apache suite — fingerprint unchanged"
fi

if [ "$RUN_APACHE" = true ]; then
  if [ -f scripts/apache/isolate-mms-vhost.sh ]; then
    bash scripts/apache/isolate-mms-vhost.sh "$ENV_FILE" || {
      echo "ERROR: failed to strip MMS proxy from non-MMS Apache vhosts"
      DEPLOY_OK=false
    }
  fi

  if [ -f scripts/apache/install-mms-vhost.sh ]; then
    # A non-zero exit here means the vhost references Apache modules that are not
    # loaded (http2/brotli/...). Downgrading that to a warning is how the site
    # ended up serving HTTP/1.1 with edge re-compression while every gate stayed
    # green, so it fails the deploy like the upstream patch below does.
    bash scripts/apache/install-mms-vhost.sh "$ENV_FILE" || {
      echo "ERROR: MMS vhost install failed — missing Apache modules or bad config for ${APP_DOMAIN_FOR_FP:-MMS_APP_DOMAIN}"
      echo "       Fix the reported modules on the host, then re-deploy."
      DEPLOY_OK=false
    }
  fi

  if [ -f scripts/fix-apache-upstream.sh ]; then
    bash scripts/fix-apache-upstream.sh "$ENV_FILE" || {
      echo "ERROR: Apache upstream patch failed — ProxyPass must point to :${MMS_PROD_BACKEND_PORT}"
      DEPLOY_OK=false
    }
  fi

  if [ "$DEPLOY_OK" = true ]; then
    # Recompute after install (conf hash may have changed intentionally).
    CURRENT_APACHE_FP="$(compute_apache_fingerprint "$APP_DOMAIN_FOR_FP" "$PORT")"
    printf '%s\n' "$CURRENT_APACHE_FP" > "$APACHE_FP_FILE"
  fi
else
  # Config fingerprint unchanged, but gracefully reload Apache to recycle reverse-proxy worker connections
  if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet apache2 2>/dev/null; then
    sudo systemctl reload apache2 2>/dev/null || true
  elif command -v apache2ctl >/dev/null 2>&1; then
    sudo apache2ctl graceful 2>/dev/null || true
  fi
fi

# Local health gate. Public apex verify is owned by deploy.yml (set MMS_DEPLOY_SKIP_PUBLIC_VERIFY=1).
if [ -f scripts/deploy-verify.sh ]; then
  if bash scripts/deploy-verify.sh "$ENV_FILE"; then
    DEPLOY_OK=true
  else
    DEPLOY_OK=false
  fi
fi

pm2 save 2>/dev/null || true

if [ -n "${DEPLOY_SHA:-}" ]; then
  printf '%s\n' "$DEPLOY_SHA" > "${ROOT_DIR}/.deploy-current-sha"
fi

if [ "$DEPLOY_OK" != true ]; then
  echo "FATAL: MMS deploy finished but services are not healthy"
  if [ -f scripts/server-diagnose.sh ]; then
    bash scripts/server-diagnose.sh "$ENV_FILE" || true
  fi
  exit 1
fi

rm -f "$FAILED_PREFLIGHT_FILE"
if [ -n "${RELEASE_NAME:-}" ]; then
  if cp -p "$ENV_FILE" "${RELEASES_DIR}/${RELEASE_NAME}.env" 2>/dev/null; then
    echo "Saved env snapshot for release ${RELEASE_NAME}."
  else
    echo "WARNING: could not save env snapshot for release ${RELEASE_NAME}; rollback will keep the current env."
  fi
fi

echo "MMSv2 deploy finished — services healthy"
if [ -n "${DEPLOY_SHA:-}" ]; then
  echo "Deployed SHA: ${DEPLOY_SHA}"
fi
exit 0
