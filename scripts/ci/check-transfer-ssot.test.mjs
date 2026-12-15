import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { findTransferSsoViolations } from "../check-transfer-ssot.mjs";

function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-transfer-ssot-"));
  for (const [relative, source] of Object.entries(files)) {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, source);
  }
  return root;
}

test("flags a second implementation outside the kernel", () => {
  const root = fixture({
    "packages/be-core/src/http/routes/registerModuleCsvExportRoutes.ts":
      "export function registerModuleCsvExportRoutes() {}\n",
    "packages/modules/example/src/backend/lib/registerModuleCsvExportRoutes.ts":
      "export function registerModuleCsvExportRoutes() {}\n",
  });
  try {
    const violations = findTransferSsoViolations(root);
    assert.equal(violations.length, 1);
    assert.equal(violations[0].kind, "duplicate-implementation");
    assert.equal(
      violations[0].file,
      "packages/modules/example/src/backend/lib/registerModuleCsvExportRoutes.ts",
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("accepts re-exports and the one kernel implementation", () => {
  const root = fixture({
    "packages/be-core/src/http/routes/registerModuleCsvExportRoutes.ts":
      "export function registerModuleCsvExportRoutes() {}\n",
    "packages/modules/example/src/backend/lib/registerModuleCsvExportRoutes.ts":
      'export { registerModuleCsvExportRoutes } from "@mms/be-core/http/routes";\n',
  });
  try {
    assert.deepEqual(findTransferSsoViolations(root), []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("flags the retired route-deps seam", () => {
  const root = fixture({
    "packages/modules/example/src/backend/routes.ts": "export const deps = getCsvRouteDeps();\n",
  });
  try {
    const violations = findTransferSsoViolations(root);
    assert.equal(violations.length, 1);
    assert.equal(violations[0].kind, "stale-seam");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
