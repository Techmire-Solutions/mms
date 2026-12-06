import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  aliasSrcRoot,
  caseMismatch,
  extractImports,
  findCaseViolations,
  resolveImport,
} from "../check-path-case.mjs";

/**
 * The gate must catch a wrong-case import on a case-insensitive macOS volume.
 * `caseMismatch` is the platform-independent half: it compares a resolved path
 * against `readdirSync`, so these tests pass on Linux too (where `existsSync`
 * would simply fail to resolve the wrong-case import in the first place).
 */

const tempDirs = [];
function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-path-case-"));
  tempDirs.push(root);
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return root;
}

test.after(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

test("extracts static, dynamic, bare and re-export specifiers with line numbers", () => {
  const source = [
    'import { a } from "./a";',
    'const b = () => import("./b");',
    'import "./styles.css";',
    'export { c } from "./c";',
  ].join("\n");
  assert.deepEqual(extractImports(source), [
    { specifier: "./a", line: 1 },
    { specifier: "./b", line: 2 },
    { specifier: "./styles.css", line: 3 },
    { specifier: "./c", line: 4 },
  ]);
});

test("resolves @/ against the owning app's src root only", () => {
  const root = fixture({ "apps/tenant-web/src/page.tsx": "export {}" });
  const file = path.join(root, "apps/tenant-web/src/page.tsx");
  assert.equal(aliasSrcRoot(root, file), path.join(root, "apps/tenant-web/src"));

  const pkgFile = path.join(root, "packages/ui/src/page.tsx");
  assert.equal(aliasSrcRoot(root, pkgFile), null);
});

test("caseMismatch accepts an exact path and names the differing segment", () => {
  const root = fixture({
    "apps/tenant-web/src/components/app/PageHeader.tsx": "export {}",
  });
  const exact = path.join(root, "apps/tenant-web/src/components/app/PageHeader.tsx");
  assert.equal(caseMismatch(root, exact), null);

  const wrongFile = path.join(root, "apps/tenant-web/src/components/app/pageHeader.tsx");
  assert.match(caseMismatch(root, wrongFile), /pageHeader\.tsx \(on disk: PageHeader\.tsx\)/);

  const wrongDir = path.join(root, "apps/tenant-web/src/Components/app/PageHeader.tsx");
  assert.match(caseMismatch(root, wrongDir), /Components \(on disk: components\)/);
});

test("findCaseViolations reports nothing for a clean tree", () => {
  const root = fixture({
    "apps/tenant-web/src/components/app/PageHeader.tsx": "export const PageHeader = 1;",
    "apps/tenant-web/src/page.tsx":
      'import { PageHeader } from "@/components/app/PageHeader";\nexport const x = PageHeader;',
  });
  assert.deepEqual(findCaseViolations({ root, roots: ["apps/tenant-web/src"] }), []);
});

test("a missing target is ignored (unresolved imports belong to other gates)", () => {
  const root = fixture({
    "apps/tenant-web/src/page.tsx": 'import { nope } from "./does-not-exist";\nexport {}',
  });
  assert.deepEqual(findCaseViolations({ root, roots: ["apps/tenant-web/src"] }), []);
});

test("resolveImport returns null for package and asset specifiers", () => {
  const root = fixture({ "apps/tenant-web/src/page.tsx": "export {}" });
  const file = path.join(root, "apps/tenant-web/src/page.tsx");
  assert.equal(resolveImport(root, file, "react"), null);
  assert.equal(resolveImport(root, file, "@mms/contracts"), null);
});

test("fails closed on an empty scan set", () => {
  const root = fixture({});
  assert.throws(
    () => findCaseViolations({ root, roots: ["apps/tenant-web/src"] }),
    /check-path-case/,
  );
});
