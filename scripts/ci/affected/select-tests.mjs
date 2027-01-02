/**
 * Selects the test files a diff can affect, grouped by the Vitest config that runs them.
 * Pure given a graph and a diff; `scripts/ci/affected-tests.mjs` is the git/CLI wrapper.
 */
import path from "node:path";

import { seedNodes } from "./change-seeds.mjs";

const TEST = /\.(test|spec)\.tsx?$/;
/** Suites that read the source tree from disk depend on files the import graph cannot see. */
const READS_TREE = /["']node:(?:fs|fs\/promises|child_process)["']|["']fs["']|import\.meta\.glob/;
const DOCS = /\.(md|mdx|txt|png|svg)$/;

/** Above this share of the unit suites, sharded full scope is faster than one long job. */
export const FULL_SCOPE_SHARE = 0.5;

/** Which Vitest config owns a test file, or null when no configured suite runs it. */
export function suiteOf(file, graph) {
  const pkg = graph.owner(file);
  if (!pkg) return null;
  const local = file.slice(pkg.dir.length + 1);
  const db = /(^|\/)(db-integration|rls)\//.test(local);
  if (db) return { group: "db", dir: pkg.dir, config: "vitest.db.config.ts", local };
  if (pkg.dir.startsWith("packages/modules/")) {
    const side = local.startsWith("src/frontend/") ? "frontend" : "backend";
    return { group: "modules", dir: pkg.dir, config: `vitest.${side}.config.ts`, local };
  }
  const frontend = ["apps/tenant-web", "apps/platform-web", "packages/ui", "packages/fe-core"];
  const group = frontend.includes(pkg.dir) ? "frontend" : "backend";
  return { group, dir: pkg.dir, config: "vitest.config.ts", local };
}

/** Setup files run before every test of a suite, so their dependencies count for all of them. */
function setupFiles(graph, dir, config) {
  const file = `${dir}/${config}`;
  if (!graph.files.has(file)) return [];
  const block = graph.read(file).match(/setupFiles:\s*\[([\s\S]*?)\]/)?.[1] ?? "";
  return [...block.matchAll(/["']([^"']+)["']/g)]
    .map(([, spec]) => graph.locate(path.posix.join(dir, spec)) ?? graph.locate(spec))
    .filter(Boolean);
}

/**
 * @param {{ graph: import("./module-graph.mjs").ModuleGraph, changed: string[],
 *   before: (file: string) => string|null }} options
 */
export function selectTests({ graph, changed, before }) {
  const suites = new Map();
  for (const file of graph.files) {
    const suite = TEST.test(file) ? suiteOf(file, graph) : null;
    if (suite) suites.set(file, suite);
  }
  const setups = new Map();
  for (const { dir, config } of suites.values()) {
    const key = `${dir}/${config}`;
    if (!setups.has(key)) setups.set(key, setupFiles(graph, dir, config));
  }

  const entries = [...suites.keys(), ...[...setups.values()].flat()];
  const reached = graph.dependentsOf(seedNodes({ graph, changed, before }), entries);

  const broken = [...graph.unresolved.keys()].filter(
    (file) => !TEST.test(file) && !/(^|\/)(test|__tests__|testing)\//.test(file),
  );
  if (broken.length > 0) {
    return { full: `imports that cannot be resolved in ${broken.slice(0, 3).join(", ")}` };
  }

  // A SQL, JSON or template edit has no importer to follow: re-test its whole package.
  const opaque = new Set(
    changed
      .filter((file) => graph.files.has(file) && !/\.[cm]?[jt]sx?$/.test(file) && !DOCS.test(file))
      .map((file) => graph.owner(file)?.dir)
      .filter(Boolean),
  );

  const unit = [...suites].filter(([, suite]) => suite.group !== "db");
  const selected = [...suites].filter(
    ([file, { dir, config }]) =>
      reached.has(file) ||
      opaque.has(dir) ||
      (opaque.size > 0 && config === "vitest.db.config.ts") ||
      setups.get(`${dir}/${config}`).some((setup) => reached.has(setup)) ||
      (changed.length > 0 && config !== "vitest.db.config.ts" && READS_TREE.test(graph.read(file))),
  );
  const unitSelected = selected.filter(([, suite]) => suite.group !== "db");
  const result = {
    full: null,
    total: unit.length,
    count: unitSelected.length,
    groups: { frontend: [], backend: [], modules: [], db: [] },
  };
  for (const [file, suite] of selected) result.groups[suite.group].push({ file, ...suite });
  if (unitSelected.length > unit.length * FULL_SCOPE_SHARE) {
    result.full = `${unitSelected.length} of ${unit.length} unit test files are affected`;
  }
  return result;
}
