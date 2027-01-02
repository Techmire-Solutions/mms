import { test } from "node:test";
import assert from "node:assert/strict";

import { WORKFLOW_PATH, globToRegExp, parseFilters, plan } from "./ci-plan.mjs";

/**
 * The local runner's scope must be derived from the workflow, not restated.
 * These tests pin the parser to the real `.github/workflows/ci.yml` and to a
 * fixture that proves the fail-closed behaviour.
 */

const FIXTURE = `
jobs:
  changes:
    steps:
      - name: Paths Filter
        uses: dorny/paths-filter@v4
        id: filter
        with:
          filters: |
            frontend:
              - 'apps/tenant-web/**'
              - 'packages/ui/**'
            backend_unit:
              - 'apps/api/**'
            backend_db:
              - 'packages/db/**'
            e2e:
              - 'e2e/**'
            full_tests:
              - 'packages/**'
              - '**/package.json'
`;

const matches = (glob, file) => globToRegExp(glob).test(file);

test("glob matching follows dorny/paths-filter semantics", () => {
  assert.equal(matches("apps/**", "apps/tenant-web/src/App.tsx"), true);
  assert.equal(matches("apps/*", "apps/tenant-web/src/App.tsx"), false);
  assert.equal(matches("apps/*", "apps/tenant-web"), true);
  assert.equal(matches("**/package.json", "package.json"), true);
  assert.equal(matches("**/package.json", "packages/ui/package.json"), true);
  assert.equal(matches("**/tsconfig*.json", "apps/api/tsconfig.build.json"), true);
  assert.equal(matches(".github/**", ".github/workflows/ci.yml"), true);
  assert.equal(matches("packages/**", "packagesx/a.ts"), false);
});

test("parses every bucket declared in the workflow filter block", () => {
  const filters = parseFilters(FIXTURE);
  assert.deepEqual(
    [...filters.keys()],
    ["frontend", "backend_unit", "backend_db", "e2e", "full_tests"],
  );
  assert.deepEqual(filters.get("backend_db"), ["packages/db/**"]);
});

test("fails closed when the filters block disappears", () => {
  assert.throws(() => parseFilters("jobs:\n  changes:\n    steps: []\n"), /filters/);
});

test("a shared-package change selects full scope and its buckets", () => {
  const { buckets, testScope } = plan({
    files: ["packages/ui/src/app/Button.tsx"],
    event: "pull_request",
    source: FIXTURE,
  });
  assert.equal(buckets.frontend, true);
  assert.equal(buckets.backend_unit, false);
  assert.equal(testScope, "full");
});

test("a docs-only pull request keeps changed scope", () => {
  const { buckets, testScope } = plan({
    files: ["docs/README.md"],
    event: "pull_request",
    source: FIXTURE,
  });
  assert.deepEqual(buckets, {
    frontend: false,
    backend_unit: false,
    backend_db: false,
    e2e: false,
  });
  assert.equal(testScope, "changed");
});

test("a push runs every bucket at full scope", () => {
  const { buckets, testScope } = plan({ files: [], event: "push", source: FIXTURE });
  assert.deepEqual(buckets, { frontend: true, backend_unit: true, backend_db: true, e2e: true });
  assert.equal(testScope, "full");
});

test("the real workflow leaves shared source to the affected-test plan", () => {
  for (const pkg of ["contracts", "db", "ui", "be-core", "fe-core"]) {
    const { testScope } = plan({ files: [`packages/${pkg}/src/index.ts`], event: "pull_request" });
    assert.equal(
      testScope,
      "changed",
      `${WORKFLOW_PATH}: packages/${pkg} source must not force full`,
    );
  }
});

test("the real workflow keeps full scope for inputs that change every suite", () => {
  for (const file of [
    "pnpm-lock.yaml",
    "packages/ui/package.json",
    "tooling/eslint-config/index.js",
    "apps/api/vitest.config.ts",
    ".github/workflows/ci.yml",
  ]) {
    assert.equal(plan({ files: [file], event: "pull_request" }).testScope, "full", file);
  }
});

test("the real workflow runs no suite for the mobile apps or Copilot guidance", () => {
  const { buckets } = plan({
    files: ["apps/mobile/lib/main.dart", ".github/instructions/mms-core.instructions.md"],
    event: "pull_request",
  });
  assert.deepEqual(Object.values(buckets), [false, false, false, false]);
});

test("the real workflow maps an API leaf change to backend jobs with changed scope", () => {
  const { buckets, testScope } = plan({
    files: ["apps/api/src/services/messagingService.ts"],
    event: "pull_request",
  });
  assert.equal(buckets.backend_unit, true);
  assert.equal(buckets.backend_db, true);
  assert.equal(testScope, "changed");
});

test("the real workflow maps a tenant-web leaf change to frontend bucket with changed scope", () => {
  const { buckets, testScope } = plan({
    files: ["apps/tenant-web/src/pages/HomePage.tsx"],
    event: "pull_request",
  });
  assert.equal(buckets.frontend, true);
  assert.equal(buckets.backend_unit, false);
  assert.equal(testScope, "changed");
});

test("the real workflow keeps a docs-only PR at changed scope", () => {
  const { buckets, testScope } = plan({ files: ["docs/open-items.md"], event: "pull_request" });
  assert.equal(testScope, "changed");
  assert.equal(buckets.frontend, false);
  assert.equal(buckets.backend_unit, false);
});
