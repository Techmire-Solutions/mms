---
description: Local dev setup, environment variables, Docker, PM2, ports, Linux compatibility, and CI workflows
paths:
  - "package.json"
  - "pnpm-workspace.yaml"
  - "turbo.json"
  - "apps/api/Dockerfile"
  - "restart_servers.sh"
  - "apps/api/.env.example"
  - "scripts/**/*.sh"
  - "scripts/apache/**"
  - "scripts/production/**"
  - "apps/api/src/index.ts"
  - ".github/workflows/**"
  - "ecosystem.config.cjs"
  - "docker-compose*.yml"
---

# MMS Operations & Infrastructure

**Workflow skills:** local install/run → `mms-dev-setup` · production Hetzner/Apache → `mms-ops-deploy` · VPS casing/LF/PM2 → `mms-linux-compatibility`.

## 1. Prerequisites & Environment Setup
- **Runtimes & Tooling:** Node.js `>=24.14.0` (native `--env-file=.env` and `--experimental-strip-types`; `dotenv` is banned), Corepack `pnpm@11.15.1`, Turbo 2 (root devDependency), PostgreSQL 16.
- **Root Commands:** `pnpm dev` (concurrent apps), `pnpm build`, `pnpm typecheck`, `pnpm test`. Local screen session: `./restart_servers.sh [status|stop|--foreground]`.

## 2. Environment Variables & Ports Configuration
- **Port Bindings:** Production Backend **`5002`** (`MMS_PRODUCTION_BACKEND_PORT`); Local Dev Backend `3000` (`MMS_DEV_BACKEND_PORT`); Local Dev Frontend `5173`. Binding to `3000` or `3001` under `NODE_ENV=production` is strictly forbidden (server must exit).
- **Subdomain Routing:** Vite dev proxy forwards `X-Forwarded-Host`; resolved via `AsyncLocalStorage` (standard `node:async_hooks`, no experimental flag).
- **Reverse Proxy & Sockets:** Apache terminates TLS HTTP/2, Brotli/gzip, and routes `/ws` & `/api/ws` via `mod_proxy_wstunnel` (timeout 60s, keepalive on). Fastify synchronizes `keepAliveTimeout` (30s) and `headersTimeout` (35s) with TCP Keep-Alive.
- **Graceful Shutdown:** On `SIGTERM`/`SIGINT`, flip `/ready` to 503, wait `SHUTDOWN_DRAIN_DELAY_MS` (5s), close server, pause BullMQ workers, and close DB pools before exit.
- **Sanctioned Wipes:** Tenant wipe: `deleteWorkspace` → `purgeTenantDataBySubdomain`. Platform reset: `POST /api/platform/settings/reset-database` (super-user only). Ad-hoc `DROP SCHEMA` or client-side wipes are banned.

## 3. Linux & Ubuntu VPS Compatibility
- **File System & Imports:** Strict case-sensitive paths matching disk. Unix LF line endings for all `.sh` scripts. Never hardcode backslashes; prefix core imports with `node:`.
- **Process Security:** Run PM2 and Node under a non-root service user (e.g. `node`/`www-data`; confirm the VPS account). Write containment covers `/var/www/mmsv2/data`, `.logs/`, and `.deploy-releases/`; application code is read-only.
- **Structured Logging:** Pino emits structured JSON directly to `stdout`. Host process managers handle rotation.

## 4. CI/CD & Deploy Procedures
- **Local CI (before push):** `pnpm ci:local` runs the pre-PR gates plus path-aware FE/BE/module/shared unit tests (`scripts/ci/local-ci.sh`), matching CI's `test_scope` from `scripts/ci/ci-plan.mjs` and `scripts/ci/affected-tests.mjs`. `changed` runs only the tests whose imports reach the diff, across packages, and leaves the production build to CI; `full` (tooling/config, manifests, lockfiles, workflows, or a change reaching over half the suites) runs everything. It skips redundant `pnpm install` / `pnpm audit` when lockfiles/manifests are unchanged, and writes a tree-state stamp (`.git/ci-local.stamp`). `pnpm ci:local:full` runs every suite in full and adds DB/RLS + E2E + Lighthouse. `.githooks/pre-commit` checks staged secrets, formatting, ratchets, and lints staged files; `.githooks/pre-push` unconditionally blocks direct pushes to `main` and runs `pnpm ci:local -- --skip-if-stamped` so a clean pre-commit pass is not duplicated on push (override only with `SKIP_LOCAL_CI=1` when the user explicitly asks). Norm owner for the gate: `mms-completion-review.md` → skill `mms-code-review`.
- **CI DAG (`ci.yml`):** `changes` path filter, `workflow-lint` (actionlint + zizmor), `typecheck-lint` (typecheck, lint, audit, i18n, mirror sync), `ratchets` (code-norms, projections, work-directory, migration hygiene), `build` (build, bundle budget), `secret-scan` (gitleaks, full history) and `sensitive-file-guard`, PR-only `dependency-review`, and path-gated `test-frontend` (4 shards on `full`), `test-backend-unit` (2 shards on `full`), `test-modules` (4 shards on `full`; one affected-only job each on `changed`), `test-backend-coverage`, `test-backend-db` (3 parallel matrix shards), `test-backend-rls`, `e2e` (sharded Playwright → `merge-reports`) all feed `ci-gate`. **Unit test scope:** `changes` sets `test_scope` — PRs run `changed` scope: `scripts/ci/affected-tests.mjs` follows imports from the diff through shared packages (dist exports and barrels included) and runs the tests that reach it, plus the delta coverage floor and the whole `@mms/contracts` suite when contracts change. DB/RLS jobs, the repeated concurrency suites and e2e are skipped when the change cannot reach them. PRs touching `tooling/**`, any `package.json`/lockfile/`pnpm-workspace.yaml`/`.nvmrc`, `turbo.json`, tsconfig, Vitest config or test setup, or `.github/{workflows,actions}/**`, and PRs that affect over half the suites, run `full` sharded suites with global coverage; every non-PR run is `full`, and `ci-gate` fails a non-PR run that is not. On push to `main`, `build` also packages, attests, and uploads the `mms-dist` release artifact; it is the only job with `id-token`/`attestations` write.
- **Deployment Flow:** `deploy.yml` triggers on a successful same-repo CI push run for `main`, downloads and attestation-verifies that run's `mms-dist` artifact (build once, promote); a manual dispatch promotes the `mms-dist` artifact of the green push CI run for that exact commit (only the `allow_unverified` incident hatch rebuilds), SCPs it to the VPS, and runs `scripts/deploy-on-server.sh` pinned to `DEPLOY_SHA` via `scripts/ci/ssh-exec.sh`. Rollback via `scripts/deploy-rollback.sh` (restores `dist/` only — migrations must be expand/contract). DDL runs before the PM2 swap and on boot via `initDb`.
- **Workflow Security:** Third-party actions pinned to full commit SHAs; checkouts set `persist-credentials: false`; secrets reach `run:` only through `env:`; the production host key is pinned via `SSH_KNOWN_HOSTS`. Enforced by the `workflow-lint` job.
- **Health Endpoints:**
  - `GET /health`: 200 liveness check (unauthenticated).
  - `GET /ready`: 200 on DB ping; 503 if PostgreSQL disconnected. PM2 curls `/ready` post-deploy.
  - `GET /metrics`: Prometheus format; requires `METRICS_ENABLED=true` and `Authorization: Bearer $METRICS_TOKEN`. Labels route patterns, never raw IDs.

## 5. Audit Operations, Statement Auditing & Storage Tiering
- **Database Auditing (`pgAudit`):** Preload `postgresql-16-pgaudit` (`pgaudit.log = 'write, ddl, role'`) to capture direct console queries and DDL bypassing Fastify.
- **Verification Cron & Tiering:** The scheduled `startAuditVerificationScheduler` (started from `apps/api/src/index.ts`) validates Merkle roots and hash chains (`mms-data-layer.md` §5). Cold audit archives (>90 days) export to WORM-locked storage (S3 Object Lock / MinIO); monthly partitions detached via automated lifecycle.

## 6. Environment Variables & Secret Lifecycle
- **Documentation & Hygiene:** Document variable shape and safe defaults in `apps/api/.env.example` in the same change. Never commit real `.env` files.
- **Client Bundle Isolation:** Only `VITE_*` keys reach the browser. Never expose `JWT_SECRET`, `DATABASE_URL`, `REDIS_URL`, or server flags in frontend code or Vite `define`.
- **Fail Closed:** Fail process startup immediately if required security credentials (`JWT_SECRET`, `DATABASE_URL`) are missing or defaulted.
- **Zero Echo:** Never log or output secrets into error messages, health endpoints, CI logs, or transcripts.

