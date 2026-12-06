import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

import {
  collectModuleSpecifiers,
  findUnresolved,
  resolveSpecifier,
} from "../check-module-exports.mjs";
import {
  checkExportsContract,
  loadStaleBaseline,
  partitionStaleTargets,
  writeStaleBaseline,
} from "../lib/exports-contract.mjs";

/** Build a throwaway module package: <tmp>/packages/modules/<slice>/… */
function makeModule(slice, files, exportsMap) {
  const dir = tempDirs[tempDirs.length - 1];
  const pkgDir = path.join(dir, "packages", "modules", slice);
  fs.mkdirSync(pkgDir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(pkgDir, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  fs.writeFileSync(
    path.join(pkgDir, "package.json"),
    JSON.stringify({ name: `@mms/mod-${slice}`, exports: exportsMap }),
  );
  return { dir: pkgDir, exports: exportsMap };
}

const tempDirs = [];
const readModule = (slice) => {
  const dir = path.join(tempDirs[tempDirs.length - 1], "packages", "modules", slice);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  return { dir, exports: manifest.exports };
};

after(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

describe("module exports gate", () => {
  it("flags a .tsx file that a .ts-first export array makes unreachable", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-mod-exports-root-"));
    tempDirs.push(root);
    makeModule(
      "iam",
      { "src/frontend/tenant/UsersPage.tsx": "export default 1;" },
      {
        "./frontend/tenant/*": ["./src/frontend/tenant/*.ts", "./src/frontend/tenant/*.tsx"],
      },
    );

    const verdict = resolveSpecifier("@mms/mod-iam/frontend/tenant/UsersPage", readModule("iam"));
    assert.equal(verdict.ok, false);
    assert.match(verdict.reason, /later array entry is unreachable/);
  });

  it("accepts the same file once the package declares an explicit entry", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-mod-exports-root-"));
    tempDirs.push(root);
    makeModule(
      "iam",
      { "src/frontend/tenant/UsersPage.tsx": "export default 1;" },
      {
        "./frontend/tenant/*": ["./src/frontend/tenant/*.ts", "./src/frontend/tenant/*.tsx"],
        "./frontend/tenant/UsersPage": "./src/frontend/tenant/UsersPage.tsx",
      },
    );

    assert.equal(
      resolveSpecifier("@mms/mod-iam/frontend/tenant/UsersPage", readModule("iam")).ok,
      true,
    );
  });

  it("resolves a .ts file through the first array entry", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-mod-exports-root-"));
    tempDirs.push(root);
    makeModule(
      "students",
      { "src/frontend/tenant/lib/helpers.ts": "export const a = 1;" },
      {
        "./frontend/tenant/lib/*": [
          "./src/frontend/tenant/lib/*.ts",
          "./src/frontend/tenant/lib/*.tsx",
        ],
      },
    );

    assert.equal(
      resolveSpecifier("@mms/mod-students/frontend/tenant/lib/helpers", readModule("students")).ok,
      true,
    );
  });

  it("reports a subpath the map does not export", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-mod-exports-root-"));
    tempDirs.push(root);
    makeModule("iam", {}, { "./frontend/tenant/lib/*": "./src/frontend/tenant/lib/*.ts" });

    const verdict = resolveSpecifier("@mms/mod-iam/frontend/tenant/nope", readModule("iam"));
    assert.equal(verdict.ok, false);
    assert.match(verdict.reason, /not exported/);
  });

  it("findUnresolved names the importing file and the specifier", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-mod-exports-root-"));
    tempDirs.push(root);
    makeModule(
      "iam",
      { "src/frontend/tenant/UsersPage.tsx": "export default 1;" },
      {
        "./frontend/tenant/*": ["./src/frontend/tenant/*.ts", "./src/frontend/tenant/*.tsx"],
      },
    );

    const failures = findUnresolved(
      new Map([
        [
          path.join(root, "apps", "platform-web", "src", "routing.ts"),
          new Set(["@mms/mod-iam/frontend/tenant/UsersPage"]),
        ],
      ]),
      readModule,
    );
    assert.equal(failures.length, 1);
    assert.match(failures[0].specifier, /UsersPage/);
    assert.match(failures[0].file, /routing\.ts$/);
  });

  it("ignores @mms/mod-* prose inside JSX/strings while capturing static and dynamic imports", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-mod-exports-scan-"));
    tempDirs.push(root);
    const page = path.join(root, "Page.tsx");
    fs.writeFileSync(
      page,
      [
        'import { UsersPage } from "@mms/mod-iam/frontend/tenant/UsersPage";',
        'const lazyMod = () => import("@mms/mod-analytics/frontend/tenant/ReportsPage");',
        "export function Banner() { return <code>@mms/mod-accounting/backend/platform</code>; }",
      ].join("\n"),
    );

    const relRoot = path.relative(process.cwd(), root);
    const scanned = collectModuleSpecifiers([relRoot]);
    assert.deepEqual([...(scanned.get(page) ?? [])].sort(), [
      "@mms/mod-analytics/frontend/tenant/ReportsPage",
      "@mms/mod-iam/frontend/tenant/UsersPage",
    ]);
  });

  it("resolves pre-build ./dist/ targets when their ./src/ TypeScript counterpart exists", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-mod-exports-dist-"));
    tempDirs.push(root);
    makeModule(
      "accounting",
      { "src/shared/index.ts": "export const x = 1;" },
      { "./shared": { import: "./dist/shared/index.js", types: "./dist/shared/index.d.ts" } },
    );

    assert.equal(resolveSpecifier("@mms/mod-accounting/shared", readModule("accounting")).ok, true);
  });
});

/** Build a throwaway workspace package: <root>/<rel>/package.json + files. */
function makePackage(root, rel, manifest, files = {}) {
  const dir = path.join(root, rel);
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest));
  return dir;
}

function contractRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-exports-contract-"));
  tempDirs.push(root);
  return root;
}

const contractFailures = (root) => checkExportsContract({ root });
const kinds = (root) => contractFailures(root).map((failure) => failure.kind);

describe("workspace exports contract", () => {
  it("flags an extensionless catch-all wildcard", () => {
    const root = contractRoot();
    makePackage(
      root,
      "packages/ui",
      { name: "@mms/ui", sideEffects: false, exports: { "./*": "./src/*" } },
      { "src/app/Button.tsx": "export const Button = 1;" },
    );

    assert.deepEqual(kinds(root), ["extension"]);
    assert.match(contractFailures(root)[0].reason, /no extension/);
  });

  it("accepts extension-complete wildcards and extensions on concrete targets", () => {
    const root = contractRoot();
    makePackage(
      root,
      "packages/ui",
      {
        name: "@mms/ui",
        sideEffects: false,
        exports: { "./app/*": "./src/app/*.tsx", "./app/Button": "./src/app/Button.tsx" },
      },
      { "src/app/Button.tsx": "export const Button = 1;" },
    );

    assert.deepEqual(contractFailures(root), []);
  });

  it("flags a stale concrete target and reports it as stale-target", () => {
    const root = contractRoot();
    makePackage(
      root,
      "packages/modules/tasks",
      {
        name: "@mms/mod-tasks",
        sideEffects: false,
        exports: { "./frontend/tenant/AttendancePage": "./src/frontend/tenant/AttendancePage.tsx" },
      },
      { "src/frontend/tenant/TasksPage.tsx": "export const TasksPage = 1;" },
    );

    const [failure] = contractFailures(root);
    assert.equal(failure.kind, "stale-target");
    assert.match(failure.reason, /does not exist/);
  });

  it("flags a dist string target without types and accepts the object form", () => {
    const bad = contractRoot();
    makePackage(
      bad,
      "packages/modules/sessions",
      {
        name: "@mms/mod-sessions",
        exports: { "./backend/service": "./dist/backend/service.js" },
      },
      { "src/backend/service.ts": "export const service = 1;" },
    );
    assert.deepEqual(kinds(bad), ["dist-types"]);

    const good = contractRoot();
    makePackage(
      good,
      "packages/modules/sessions",
      {
        name: "@mms/mod-sessions",
        exports: {
          "./backend/service": {
            import: "./dist/backend/service.js",
            types: "./dist/backend/service.d.ts",
          },
        },
      },
      { "src/backend/service.ts": "export const service = 1;" },
    );
    assert.deepEqual(contractFailures(good), []);
  });

  it("flags a source-class package without sideEffects: false", () => {
    const root = contractRoot();
    makePackage(
      root,
      "packages/fe-core",
      { name: "@mms/fe-core", exports: { "./lib/*": "./src/lib/*.ts" } },
      { "src/lib/a.ts": "export const a = 1;" },
    );

    assert.deepEqual(kinds(root), ["side-effects"]);
  });
});

describe("stale-target register", () => {
  const stale = (pkg, key) => ({
    package: pkg,
    key,
    kind: "stale-target",
    reason: "target does not exist",
  });

  it("suppresses registered dead keys, names new ones, and reports fixed ones", () => {
    const failures = [stale("@mms/mod-a", "./old"), stale("@mms/mod-a", "./new")];
    const baseline = new Map([["@mms/mod-a", new Set(["./old", "./fixed"])]]);

    const { unexplained, resolved } = partitionStaleTargets(failures, baseline);
    assert.deepEqual(
      unexplained.map((failure) => failure.key),
      ["./new"],
    );
    assert.deepEqual(
      resolved.map((entry) => entry.key),
      ["./fixed"],
    );
  });

  it("round-trips a baseline that only contains stale targets, sorted", () => {
    const root = contractRoot();
    writeStaleBaseline(
      [stale("@mms/mod-b", "./z"), stale("@mms/mod-a", "./y"), { ...stale("@mms/mod-a", "./x") }],
      root,
    );
    assert.deepEqual(
      [...loadStaleBaseline(root)].map(([pkg, keys]) => [pkg, [...keys]]),
      [
        ["@mms/mod-a", ["./x", "./y"]],
        ["@mms/mod-b", ["./z"]],
      ],
    );
  });
});
