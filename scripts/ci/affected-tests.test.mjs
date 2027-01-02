import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

import { ROOT } from "../lib/repo-paths.mjs";
import { buildPlan, buildRuns } from "./affected-tests.mjs";
import { diffDictionary, isAdditive } from "./affected/change-seeds.mjs";
import { ModuleGraph, parseModule } from "./affected/module-graph.mjs";
import { selectTests } from "./affected/select-tests.mjs";

const EN = "packages/contracts/src/i18n/appTranslationsEnX.ts";

/** A miniature workspace with the shapes that defeat `vitest --changed`. */
const WORKSPACE = {
  "packages/contracts/package.json": JSON.stringify({
    name: "@mms/contracts",
    exports: { ".": { import: "./dist/index.js" }, "./i18n/*": { import: "./dist/i18n/*.js" } },
  }),
  "packages/contracts/vitest.config.ts": "export default {};",
  // `mixed` defines one name and re-exports others; it must not claim every name it lacks.
  "packages/contracts/src/mixed.ts": 'export * from "./extra.js";\nexport const mixed = 1;\n',
  "packages/contracts/src/extra.ts": "export const extra = 1;\n",
  "packages/contracts/src/index.ts":
    'export * from "./mixed.js";\nexport * from "./money.js";\nexport * from "./phone.js";\n',
  "packages/contracts/src/money.ts": "export const money = 1;\n",
  "packages/contracts/src/phone.ts": "export function phone() {}\nexport interface Phone {}\n",
  [EN]: 'export const X = {\n  "x.title": "Title",\n  "x.body": "Body",\n};\n',
  "packages/contracts/src/phone.test.ts": 'import { phone } from "./phone.js";\n',
  "packages/modules/fees/package.json": JSON.stringify({
    name: "@mms/mod-fees",
    exports: { "./backend": { import: "./dist/backend/index.js" } },
  }),
  "packages/modules/fees/vitest.backend.config.ts":
    'export default { setupFiles: ["./src/setup.ts"] };',
  "packages/modules/fees/src/setup.ts": "export {};\n",
  "packages/modules/fees/src/backend/index.ts": 'import { money } from "@mms/contracts";\n',
  "packages/modules/fees/src/backend/fees.test.ts": 'import "./index.js";\n',
  "apps/api/package.json": JSON.stringify({ name: "mms-api" }),
  "apps/api/vitest.config.ts": "export default {};",
  "apps/api/src/app.ts": 'import * as fees from "@mms/mod-fees/backend";\n',
  "apps/api/src/__tests__/app.test.ts": 'vi.mock("@mms/contracts");\nawait import("@/app");\n',
  "apps/api/src/__tests__/dial.test.ts":
    'const { phone } = await import("@mms/contracts");\ntype P = import("@mms/contracts").Money;\n',
  "apps/api/src/__tests__/title.test.ts": 'expect("x.title");\n',
  "apps/api/src/__tests__/types.test.ts": 'import type { Phone } from "@mms/contracts";\n',
  "apps/api/src/__tests__/scan.test.ts": 'import fs from "node:fs";\n',
  "apps/api/src/__tests__/db-integration/fees.test.ts": 'import "../../app.js";\n',
  "apps/api/migrations/1.sql": "select 1;",
};

const dirs = [];
after(() => dirs.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

function select(changes, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-affected-"));
  dirs.push(root);
  const files = { ...WORKSPACE, ...extra, ...changes };
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  const graph = new ModuleGraph({ root, files: Object.keys(files) });
  const before = (file) => WORKSPACE[file] ?? null;
  const result = selectTests({ graph, changed: Object.keys(changes), before });
  const names = Object.values(result.groups ?? {})
    .flat()
    .map(({ file }) => file.replace(/^.*\/(src\/__tests__\/|src\/)/, ""));
  return { ...result, names: names.toSorted() };
}

describe("affected test selection", () => {
  it("follows a shared change through dist exports, barrels, modules and apps", () => {
    const { names } = select({ "packages/contracts/src/money.ts": "export const money = 2;\n" });
    assert.deepEqual(names, [
      "app.test.ts",
      "backend/fees.test.ts",
      "db-integration/fees.test.ts",
      "scan.test.ts",
    ]);
  });

  it("does not run tests that only import a sibling of the change, or only its types", () => {
    const { names } = select({
      "packages/contracts/src/phone.ts": "export function phone() { 1; }\n",
    });
    assert.deepEqual(names, ["dial.test.ts", "phone.test.ts", "scan.test.ts"]);
  });

  it("re-tests users of an edited translation, and nobody for a new one", () => {
    const edited = select({ [EN]: WORKSPACE[EN].replace('"Title"', '"Heading"') });
    assert.deepEqual(edited.names, ["scan.test.ts", "title.test.ts"]);
    const added = select({ [EN]: WORKSPACE[EN].replace("};", '  "x.new": "New",\n};') });
    assert.deepEqual(added.names, ["scan.test.ts"]);
  });

  it("re-tests importers when a barrel loses an export but not when it gains one", () => {
    const barrel = "packages/contracts/src/index.ts";
    assert.deepEqual(
      select({ [barrel]: `${WORKSPACE[barrel]}export * from "./i18n/x.js";\n` }).names,
      ["scan.test.ts"],
    );
    const { names } = select({ [barrel]: 'export { money } from "./money.js";\n' });
    assert.ok(names.includes("backend/fees.test.ts") && names.includes("dial.test.ts"));
  });

  it("runs the whole package and the DB suites for files no import can reach", () => {
    const { groups } = select({ "apps/api/migrations/1.sql": "select 2;" });
    assert.equal(groups.backend.length, 5);
    assert.equal(groups.db.length, 1);
  });

  it("runs every test of a suite whose setup file changed", () => {
    const { names } = select({ "packages/modules/fees/src/setup.ts": "export const a = 1;\n" });
    assert.ok(names.includes("backend/fees.test.ts"));
  });

  it("falls back to full scope when source has an import it cannot resolve", () => {
    const { full } = select({ "apps/api/src/app.ts": 'import { a } from "./missing.js";\n' });
    assert.match(full, /cannot be resolved in apps\/api\/src\/app\.ts/);
  });
});

describe("parsing", () => {
  it("separates runtime imports from type-only ones", () => {
    const { statics } = parseModule(
      'import { type A, b as c } from "x";\nimport type { D } from "y";\n',
    );
    assert.deepEqual(statics, [
      {
        kind: "import",
        spec: "x",
        names: [{ name: "b", alias: "c" }],
        star: false,
        starAlias: undefined,
      },
    ]);
  });

  it("detects structural dictionary edits and reordered lines", () => {
    assert.deepEqual(
      diffDictionary('const a = {\n  "k": "1",\n};', 'const b = {\n  "k": "1",\n};'),
      {
        keys: [],
        structural: true,
      },
    );
    assert.equal(isAdditive("a\nb", "a\nnew\nb"), true);
    assert.equal(isAdditive("a\nb", "b\na"), false);
  });
});

describe("plan and runs", () => {
  const selection = {
    full: null,
    count: 1,
    total: 9,
    groups: { frontend: [], backend: [], modules: [], db: [{ file: "x/raceDb.test.ts" }] },
  };
  const concurrencySource = '"src/raceDb.test.ts"';
  const base = {
    selection,
    changed: ["packages/db/src/a.ts"],
    scope: "changed",
    concurrencySource,
  };

  it("narrows services to what the change reaches", () => {
    const { reason, ...outputs } = buildPlan(base);
    assert.deepEqual(outputs, {
      test_scope: "changed",
      db: true,
      db_concurrency: true,
      runtime: true,
    });
    assert.equal(reason, "1 of 9 unit test files are affected");
    const testOnly = buildPlan({ ...base, changed: ["apps/api/src/a.test.ts"] });
    assert.equal(testOnly.runtime, false);
  });

  it("turns everything on for a config change or a wide selection", () => {
    for (const input of [
      { ...base, scope: "full" },
      { ...base, selection: { full: "imports that cannot be resolved in a.ts" } },
    ]) {
      const { reason, ...outputs } = buildPlan(input);
      assert.deepEqual(Object.values(outputs), ["full", true, true, true]);
    }
  });

  it("collects coverage for apps and enforces the contracts floors when contracts change", () => {
    const tests = [
      { dir: "apps/api", config: "vitest.config.ts", local: "src/a.test.ts" },
      { dir: "packages/contracts", config: "vitest.config.ts", local: "src/b.test.ts" },
    ];
    const runs = buildRuns(tests, ["packages/contracts/src/money.ts"]);
    const contracts = runs.find(({ dir }) => dir === "packages/contracts");
    assert.deepEqual([contracts.files, contracts.args], [[], ["--coverage"]]);
    const api = runs.find(({ dir }) => dir === "apps/api");
    assert.ok(api.args.includes("--coverage.reportsDirectory=coverage-changed"));
  });
});

describe("real repository", () => {
  const files = execFileSync("git", ["ls-files", "apps", "packages"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\n")
    .filter((file) => file && fs.existsSync(path.join(ROOT, file)));

  it("resolves every source import and keeps a contracts edit below full scope", () => {
    const graph = new ModuleGraph({ root: ROOT, files });
    const changed = ["packages/contracts/src/finance/financeCollect.ts"];
    const { full, count, groups } = selectTests({ graph, changed, before: () => null });
    assert.equal(full, null);
    assert.ok(count > 50, `expected real dependents, got ${count}`);
    assert.ok(groups.modules.some(({ file }) => file.includes("modules/billing/")));
    assert.ok(groups.db.length > 0);
  });
});
