#!/usr/bin/env node
/**
 * Path-case gate — catch imports that only resolve on a case-insensitive filesystem.
 *
 * macOS APFS is case-insensitive by default, Linux (CI, the VPS) is not. A file
 * named `UserCard.tsx` imported as `./userCard` typechecks and tests green on a
 * developer machine and fails `tsc`/Vite on `ubuntu-24.04`. `check:linux-compat`
 * covers CRLF and execute bits but never actually checked casing.
 *
 * The check resolves each relative / `@/` import to an existing file, then walks
 * the path segment by segment against `readdirSync` — never `existsSync`, whose
 * result is case-insensitive on APFS and would hide the bug.
 *
 * Ignored: `node_modules`, `dist`, `coverage*`, `.vitest-reports`, dot-dirs.
 *
 * Usage: node scripts/check-path-case.mjs [--json]
 * Exported for `scripts/ci/path-case.test.mjs`.
 */
import fs from "node:fs";
import path from "node:path";

import { ROOT, EmptyScanError } from "./lib/repo-paths.mjs";

const DEFAULT_ROOTS = Object.freeze([
  "apps/tenant-web/src",
  "apps/platform-web/src",
  "apps/api/src",
  "packages/contracts/src",
  "packages/db/src",
  "packages/be-core/src",
  "packages/fe-core/src",
  "packages/ui/src",
  "e2e",
]);

const IGNORED_DIRS = new Set([
  "node_modules",
  "dist",
  "coverage",
  "coverage-changed",
  ".vitest-reports",
  ".turbo",
]);

const SOURCE_EXTENSIONS = [".ts", ".tsx"];
const RESOLVE_SUFFIXES = ["", ".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx", "/index.js"];
const IMPORT_PATTERN =
  /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|export\s+(?:\*|\{[^}]*\})\s+from\s+)["']([^"']+)["']/g;

/** Read a directory once per run; case-sensitive membership is the point. */
const readdirCache = new Map();
function entries(dir) {
  if (!readdirCache.has(dir)) readdirCache.set(dir, fs.readdirSync(dir));
  return readdirCache.get(dir);
}

function walk(dir, out = []) {
  let dirEntries;
  try {
    dirEntries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of dirEntries) {
    if (entry.name.startsWith(".") || IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (SOURCE_EXTENSIONS.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

/** Extract candidate specifiers with their 1-based line numbers. */
export function extractImports(source) {
  const imports = [];
  for (const match of source.matchAll(IMPORT_PATTERN)) {
    const line = source.slice(0, match.index).split("\n").length;
    imports.push({ specifier: match[1], line });
  }
  return imports;
}

/** `@/x` under `apps/<app>/src` resolves against that app's src root. */
export function aliasSrcRoot(root, file) {
  const rel = path.relative(root, file).split(path.sep).join("/");
  const match = rel.match(/^apps\/[^/]+\/src\//);
  return match ? path.join(root, "apps", rel.split("/")[1], "src") : null;
}

/**
 * Resolve an import to a repo file, or null when it is not file-shaped
 * (package import, asset, CSS). Resolution uses existing files only; the
 * caller then verifies exact case.
 */
export function resolveImport(root, file, specifier) {
  let base;
  if (specifier.startsWith("@/")) {
    const srcRoot = aliasSrcRoot(root, file);
    if (!srcRoot) return null;
    base = path.join(srcRoot, specifier.slice(2));
  } else if (specifier.startsWith("./") || specifier.startsWith("../")) {
    base = path.resolve(path.dirname(file), specifier);
  } else {
    return null;
  }

  for (const suffix of RESOLVE_SUFFIXES) {
    const candidate = `${base}${suffix}`;
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Verify every segment of `target` against the directory listing.
 * @returns {null | string} the first segment whose on-disk case differs
 */
export function caseMismatch(root, target) {
  const rel = path.relative(root, target);
  if (rel.startsWith("..")) return null;
  let current = root;
  for (const segment of rel.split(path.sep)) {
    let names;
    try {
      names = entries(current);
    } catch {
      return segment;
    }
    if (!names.includes(segment)) {
      const actual = names.find((name) => name.toLowerCase() === segment.toLowerCase());
      return actual ? `${segment} (on disk: ${actual})` : segment;
    }
    current = path.join(current, segment);
  }
  return null;
}

/**
 * @param {{ root?: string, roots?: string[] }} [options]
 * @returns {Array<{ file: string, line: number, specifier: string, reason: string }>}
 */
export function findCaseViolations({ root = ROOT, roots = DEFAULT_ROOTS } = {}) {
  const files = [];
  for (const rel of roots) {
    const dir = path.join(root, rel);
    if (fs.existsSync(dir)) walk(dir, files);
  }
  if (files.length === 0) throw new EmptyScanError("check-path-case", roots.join(", "));

  const violations = [];
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    for (const { specifier, line } of extractImports(source)) {
      const target = resolveImport(root, file, specifier);
      if (!target) continue;
      const mismatch = caseMismatch(root, target);
      if (mismatch) {
        violations.push({
          file: path.relative(root, file).split(path.sep).join("/"),
          line,
          specifier,
          reason: `imported path segment "${mismatch}" does not match the on-disk case`,
        });
      }
    }
  }
  return violations.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

function main() {
  const json = process.argv.includes("--json");
  const violations = findCaseViolations();

  if (json) {
    process.stdout.write(`${JSON.stringify({ violations }, null, 2)}\n`);
  } else if (violations.length === 0) {
    console.log("✓ every relative/alias import matches the on-disk path case");
  } else {
    console.error(`✗ ${violations.length} case-mismatched import(s) (Linux/CI will fail):`);
    for (const { file, line, specifier, reason } of violations) {
      console.error(`    ${file}:${line}\n      ${specifier}\n      ${reason}`);
    }
    console.error("\nFix: rename the import (or the file) so the case matches exactly.");
  }
  process.exitCode = violations.length === 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (error) {
    if (error instanceof EmptyScanError) {
      console.error(`✗ ${error.message}`);
      process.exitCode = 1;
    } else {
      throw error;
    }
  }
}
