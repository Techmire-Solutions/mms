#!/usr/bin/env node
// Gate: module CSV transfer orchestration has exactly one implementation.
//
// The import/export route helpers and the import-service factory live in
// `packages/be-core`. Modules (and `apps/api`) may re-export them, but a second
// implementation is how the route semantics drifted before (rate limits, error
// classification, idempotency checks).

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { IGNORED_DIRS, ROOT, SOURCE_EXTENSIONS } from "./lib/repo-paths.mjs";

const IMPLEMENTATION_NAMES = [
  "registerModuleCsvExportRoutes",
  "registerModuleCsvImportRoutes",
  "createModuleImportService",
];

const ALLOWED_IMPLEMENTATION_FILES = new Set([
  "packages/be-core/src/http/routes/registerModuleCsvExportRoutes.ts",
  "packages/be-core/src/http/routes/registerModuleCsvImportRoutes.ts",
  "packages/be-core/src/jobs/createModuleImportService.ts",
]);

const STALE_SEAM_NAMES = ["getCsvRouteDeps", "configureCsvRouteDeps"];

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
      continue;
    }
    if (!SOURCE_EXTENSIONS.includes(path.extname(entry.name))) continue;
    if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name)) continue;
    out.push(full);
  }
}

function relative(root, file) {
  return path.relative(root, file).split(path.sep).join("/");
}

/**
 * Finds duplicate transfer implementations and stale seam usage.
 * @param {string} [root] repository root (tests pass a fixture directory)
 * @returns {{ file: string, kind: string, detail: string }[]}
 */
export function findTransferSsoViolations(root = ROOT) {
  const files = [];
  walk(path.join(root, "packages"), files);
  walk(path.join(root, "apps"), files);
  if (files.length === 0) {
    throw new Error("transfer-ssot scan found no source files");
  }

  const violations = [];
  for (const file of files) {
    const rel = relative(root, file);
    const source = fs.readFileSync(file, "utf8");
    const definition = new RegExp(
      `(?:export\\s+)?(?:async\\s+)?(?:function|const|let)\\s+(${IMPLEMENTATION_NAMES.join("|")})\\b`,
    ).exec(source);
    if (definition && !ALLOWED_IMPLEMENTATION_FILES.has(rel)) {
      violations.push({
        file: rel,
        kind: "duplicate-implementation",
        detail: `${definition[1]} must live only in packages/be-core`,
      });
    }

    const seam = STALE_SEAM_NAMES.find((name) => new RegExp(`\\b${name}\\b`).test(source));
    if (seam) {
      violations.push({
        file: rel,
        kind: "stale-seam",
        detail: `${seam} was replaced by the shared be-core route helper`,
      });
    }
  }
  return violations;
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const violations = findTransferSsoViolations();
  if (violations.length > 0) {
    for (const violation of violations) {
      console.error(`✗ ${violation.file}: ${violation.detail} (${violation.kind})`);
    }
    process.exit(1);
  }
  console.log("✓ transfer SSOT: one route/import-service implementation in @mms/be-core");
}
