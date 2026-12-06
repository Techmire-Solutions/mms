import fs from "node:fs";
import path from "node:path";

import { ROOT } from "./repo-paths.mjs";

/**
 * Workspace `package.json#exports` contract (ADR-022).
 *
 * A Node `exports` target is resolved *literally*: the map is the public API, so a
 * target that does not exist resolves for nobody and a target without an extension
 * cannot fall through to `.tsx`. This module checks the map itself (the sibling gate
 * `check-module-exports` checks what consumers actually import).
 *
 * Norms enforced here (`mms-structure-naming` §1):
 *   - extension-complete targets: `./src/*` is banned, `./src/*.tsx` is fine;
 *   - every concrete target exists on disk (catches stale keys after a move/rename);
 *   - a `./dist/` target carries a `types` condition (dist-class packaging);
 *   - a package that exports `./src/` declares `"sideEffects": false` (source-class).
 */

/** Roots that hold workspace packages (mirrors `pnpm-workspace.yaml`). */
export const PACKAGE_ROOTS = Object.freeze([
  "apps",
  "packages",
  "packages/modules",
  "tooling",
  "e2e",
]);

const TARGET_EXTENSION = /\.(?:ts|tsx|js|mjs|cjs|json)$/;
const DIST_TARGET = /^\.\/dist\//;

function isDir(dir) {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/** Every workspace package that ships a `package.json`, sorted by package name. */
export function listWorkspacePackages(root = ROOT) {
  const packages = [];
  for (const rel of PACKAGE_ROOTS) {
    const base = path.join(root, rel);
    if (!isDir(base)) continue;
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(base, entry.name);
      const manifestPath = path.join(dir, "package.json");
      if (!fs.existsSync(manifestPath)) continue;
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      packages.push({ dir, manifestPath, manifest });
    }
  }
  return packages.sort((a, b) => (a.manifest.name ?? "").localeCompare(b.manifest.name ?? ""));
}

/** Flatten an `exports` value (string | array | conditions object) into target strings. */
export function flattenExportTargets(value) {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(flattenExportTargets);
  if (value && typeof value === "object") {
    return ["import", "default", "require", "types"].flatMap((key) =>
      flattenExportTargets(value[key]),
    );
  }
  return [];
}

/** `./dist/backend/x.js` → `./src/backend/x`, so a built target can be checked against source. */
export function sourceStemForDistTarget(target) {
  if (!DIST_TARGET.test(target)) return null;
  return target.replace(DIST_TARGET, "./src/").replace(/\.(?:d\.ts|js|mjs|cjs)$/, "");
}

function targetExists(packageDir, target) {
  if (fs.existsSync(path.join(packageDir, target))) return true;
  const stem = sourceStemForDistTarget(target);
  if (!stem) return false;
  return [".ts", ".tsx", ".js"].some((ext) =>
    fs.existsSync(path.join(packageDir, `${stem}${ext}`)),
  );
}

/**
 * @param {{ root?: string, packages?: ReturnType<typeof listWorkspacePackages> }} [options]
 * @returns {Array<{ package: string, key: string, kind: string, reason: string }>}
 */
export function checkExportsContract({ root = ROOT, packages } = {}) {
  const failures = [];
  const fail = (pkg, key, kind, reason) =>
    failures.push({ package: pkg.manifest.name ?? pkg.manifestPath, key, kind, reason });

  for (const pkg of packages ?? listWorkspacePackages(root)) {
    const map = pkg.manifest.exports;
    if (!map || typeof map !== "object" || Array.isArray(map)) continue;
    const entries = Object.entries(map);
    const targets = entries.flatMap(([key, value]) =>
      flattenExportTargets(value).map((target) => ({ key, target })),
    );

    for (const { key, target } of targets) {
      if (key === "./package.json") continue;
      if (!TARGET_EXTENSION.test(target)) {
        fail(
          pkg,
          key,
          "extension",
          `target "${target}" has no extension (wildcards must stay extension-complete)`,
        );
      }
    }

    for (const [key, value] of entries) {
      if (key === "./package.json") continue;
      const distTargets = flattenExportTargets(value).filter((target) => DIST_TARGET.test(target));
      if (distTargets.length === 0) continue;
      const carriesTypes =
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        typeof value.types === "string";
      if (!carriesTypes) {
        fail(
          pkg,
          key,
          "dist-types",
          `dist target "${distTargets[0]}" must carry a "types" condition`,
        );
      }
    }

    for (const { key, target } of targets) {
      if (key === "./package.json" || target.includes("*")) continue;
      if (!targetExists(pkg.dir, target)) {
        fail(pkg, key, "stale-target", `target "${target}" does not exist`);
      }
    }

    if (
      targets.some(({ target }) => target.startsWith("./src/")) &&
      pkg.manifest.sideEffects !== false
    ) {
      fail(
        pkg,
        "sideEffects",
        "side-effects",
        'source-class package must declare "sideEffects": false',
      );
    }
  }

  return failures.sort(
    (a, b) =>
      a.package.localeCompare(b.package) ||
      a.key.localeCompare(b.key) ||
      a.reason.localeCompare(b.reason),
  );
}

/**
 * Stale-target debt register. Dead `exports` keys accumulated before this gate existed
 * (module extractions copied entries for files that stayed behind). The baseline is an
 * **exact set**, not a count: a new dead key fails, and a fixed key fails until the
 * baseline is regenerated — the register can only shrink.
 */
export const STALE_BASELINE_PATH = "scripts/ci/exports-contract-baseline.json";

/** @returns {Map<string, Set<string>>} package name → set of dead export keys */
export function loadStaleBaseline(root = ROOT) {
  const file = path.join(root, STALE_BASELINE_PATH);
  if (!fs.existsSync(file)) return new Map();
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  return new Map(Object.entries(raw.staleTargets ?? {}).map(([pkg, keys]) => [pkg, new Set(keys)]));
}

/** Rewrite the register from the current failures (sorted, deterministic). */
export function writeStaleBaseline(failures, root = ROOT) {
  const grouped = new Map();
  for (const failure of failures) {
    if (failure.kind !== "stale-target") continue;
    if (!grouped.has(failure.package)) grouped.set(failure.package, new Set());
    grouped.get(failure.package).add(failure.key);
  }
  const staleTargets = {};
  for (const pkg of [...grouped.keys()].sort()) {
    staleTargets[pkg] = [...grouped.get(pkg)].sort();
  }
  const payload = {
    _comment:
      "Dead exports keys recorded before `check:module-exports` enforced target existence. " +
      "Regenerate with `node scripts/check-module-exports.mjs --update-baseline`; the set may only shrink.",
    staleTargets,
  };
  const file = path.join(root, STALE_BASELINE_PATH);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`);
}

/**
 * Split the current stale-target failures against the register.
 * @returns {{ unexplained: Array<{package: string, key: string, reason: string}>, resolved: Array<{package: string, key: string}> }}
 */
export function partitionStaleTargets(failures, baseline) {
  const registered = new Set();
  for (const [pkg, keys] of baseline) {
    for (const key of keys) registered.add(`${pkg}|${key}`);
  }
  const current = new Set();
  const unexplained = [];
  for (const failure of failures) {
    if (failure.kind !== "stale-target") continue;
    const id = `${failure.package}|${failure.key}`;
    current.add(id);
    if (!registered.has(id)) unexplained.push(failure);
  }
  const resolved = [...registered]
    .filter((id) => !current.has(id))
    .map((id) => {
      const [pkg, ...key] = id.split("|");
      return { package: pkg, key: key.join("|") };
    });
  return { unexplained, resolved };
}
