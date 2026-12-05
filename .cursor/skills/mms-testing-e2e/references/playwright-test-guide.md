# Playwright E2E Testing Guide

Operational guide for writing, running, and debugging end-to-end browser specs in MMS.

## 1. Directory Structure

All E2E assets live in `e2e/`:

```
e2e/
├── helpers/              # Authentication bootstrap, tenant seed helpers, axe utilities
├── tests/
│   ├── a11y/             # Automated accessibility scans (axe-core)
│   ├── features/         # Cross-module feature workflows
│   ├── platform/         # Platform Console apex specs
│   ├── responsive/       # Viewport & RTL horizontal overflow checks
│   └── tenant/           # Tenant workspace module CRUD specs
└── playwright.config.ts  # Playwright configuration, projects, webServer
```

## 2. Common Execution Commands

```bash
# Run all E2E specs
pnpm test:e2e

# Run only Platform Console apex specs
pnpm test:e2e tests/platform/

# Run only Tenant Workspace specs
pnpm test:e2e tests/tenant/

# Run responsive viewport tests
pnpm test:e2e tests/responsive/responsive-shell.spec.ts

# Run accessibility axe scan
pnpm test:e2e tests/a11y/a11y-shell.spec.ts

# Run headed for visual debugging
pnpm test:e2e --headed
```

## 3. Auth Bootstrap

Specs avoid submitting the login form on every test. Auth is bootstrapped through the real API login in `e2e/helpers/tenantBootstrap.ts` (→ `loginTenant`), not a committed `storageState`.
- Cookies are `mms_access` (tenant) and `mms_platform_access` (platform), set by the API.
- `e2e/playwright.config.ts` defines `chromium`, `platform`, and `a11y` projects; there is no storage-state/auth setup project.
