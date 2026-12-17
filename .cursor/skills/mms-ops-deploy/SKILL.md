---
name: mms-ops-deploy
description: Operates Hetzner prod (Apache vhosts, PORT 5002, domain, GitHub Actions deploy, PM2). Use when deploy/server fixes. Do NOT use for local dev (use mms-dev-setup), portability audits (use mms-linux-compatibility), or outages (use mms-incident-response).
license: Proprietary
metadata:
  owner: mms-platform
  last-verified: 2026-10-16
compatibility: Requires SSH access to the Hetzner VPS and PM2/Apache on the server; never run against production without an explicit instruction.
---

# MMS Ops & Production Deploy

**Rules (norms SSOT):** `mms-ops-infrastructure.mdc` · `mms-auth-security.mdc` · `mms-completion-review.mdc`.

## When to use

- Fixing a production server, failed deploy, or wrong domain routing
- Operating Apache/PM2 deploy on the Hetzner host

Operational procedure for deploying, configuring, and verifying the production MMS environment on Hetzner VPS.

## 1. Critical Invariants

- **Production Port 5002**: Production Fastify listens on `5002` (default `HOST=0.0.0.0`; set `HOST=127.0.0.1` on the VPS for loopback-only behind Apache). Ports 3000/3001 are forbidden on production.
- **Automated Deployments**: Deploy exclusively via GitHub Actions artifacts (`deploy.yml` → `deploy-on-server.sh`). Never edit code directly on production hosts.
- **Strict Apache Vhost Isolation**: Foreign domains must never proxy to MMS (`apply-production-host-isolation.sh`).
- **Database Safety**: Schema migrations run forward-only on server boot (`initDb`). `drizzle-kit push` is strictly banned in production.
- **Rollback-Compatible Migrations**: `deploy-rollback.sh` restores only `dist/`; migrations already applied stay applied. Every migration must be expand/contract — release N-1 must keep running against release N's schema — or automated rollback leaves a broken site.
- **Build Once, Promote**: CI's push run on `main` builds, checksums, and attests `mms-dist.tar.gz`; `deploy.yml` downloads that artifact and runs `gh attestation verify` before shipping it. Only the `allow_unverified` incident hatch rebuilds; a normal manual dispatch promotes the green CI artifact for that exact commit.
- **SSH Trust & Secrets**: Host key is pinned via the `SSH_KNOWN_HOSTS` secret (`.github/actions/ssh-setup`). Remote steps run through `scripts/ci/ssh-exec.sh`, which streams `%q`-quoted env over stdin — never interpolate secrets into the ssh argv. No GitHub token is sent to the server (public repo, anonymous fetch).
- **Do Not Set MMS_API_URL**: Platform serves unified apex + tenant routes from `https://${MMS_APP_DOMAIN}`. Deploy scripts strip legacy `MMS_API_URL`.

## 2. Domain & Subdomain Architecture

- **Platform Apex**: `MMS_APP_DOMAIN` (e.g. `mmsv2.example.com`) for platform auth and onboarding.
- **Tenant Subdomains**: `{slug}.MMS_APP_DOMAIN` for individual madrasa workspaces.
- **Subdomain Triad**:
  1. DNS: `A`/`CNAME` record for apex and `*.MMS_APP_DOMAIN` pointing to server IP.
  2. TLS: Certbot-managed certificate covering the apex + every registered tenant subdomain via HTTP-01 (`renew-tls-cert.yml`, scheduled and manually dispatchable). Certbot is the single owner of `/etc/letsencrypt`; no DNS-provider credentials are required. Optional wildcard coverage requires a configured DNS-provider credential and must not introduce a second ACME client writing into certbot's lineage.
  3. Apache: `000-mmsv2.conf` (template `scripts/apache/mmsv2-vhost.conf.template`, installed by `scripts/apache/install-mms-vhost.sh`) with `ServerAlias *.MMS_APP_DOMAIN` proxying to `http://127.0.0.1:5002`.

## 3. Server Execution Commands (`/var/www/mmsv2`)

```bash
# Environment & Host Configuration
bash scripts/merge-backend-env.sh apps/api/.env
bash scripts/apply-production-host-isolation.sh apps/api/.env

# Deployment & Rollback
bash scripts/deploy-on-server.sh          # Expects DEPLOY_SHA + /tmp/mms-dist.tar.gz
bash scripts/deploy-rollback.sh [sha|list]

# Diagnostics & Tenant Verification
bash scripts/server-diagnose.sh apps/api/.env
bash scripts/verify-tenant-hosts.sh <subdomain> apps/api/.env
```

## 4. Production Health Verification

Run post-deployment verification checks against apex and tenant endpoints:

```bash
# Apex Health Checks
curl -fsS "https://${MMS_APP_DOMAIN}/health"
curl -fsS "https://${MMS_APP_DOMAIN}/ready"
curl -fsS "https://${MMS_APP_DOMAIN}/api/public/deployment-config"
curl -fsS "https://${MMS_APP_DOMAIN}/api/platform/auth/setup/status"

# Tenant Health Check
curl -fsS "https://<tenant-slug>.${MMS_APP_DOMAIN}/health"
```

## References

- Hetzner Deployment & Rollback Runbook: `references/hetzner-deploy-cheatsheet.md`

## Related skills

`mms-incident-response`, `mms-release-versioning`, `mms-dev-setup`, `mms-linux-compatibility`.
