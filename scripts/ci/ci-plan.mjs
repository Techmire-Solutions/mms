#!/usr/bin/env node
/**
 * CI plan — derive the GitHub workflow's path buckets and test scope from
 * `.github/workflows/ci.yml`, so local CI cannot drift from the remote one.
 *
 * Why this exists: `local-ci.sh` used to hard-code its own glob lists and
 * `SCOPE=full` only for tooling/config paths, while CI marks a PR `full` for any
 * `apps/**`, `packages/**`, `tooling/**`, dependency, tsconfig, vitest-config or
 * `.github/**` change. A `packages/ui` PR therefore ran full shards **with the
 * coverage gate** in CI and affected-only tests locally — the 2026-12-06 coverage
 * failure (platform-web branches 39.78 < 40) was invisible before push.
 *
 * The workflow stays the single source of truth: this module parses the
 * `changes` job's `filters: |` block and reimplements dorny/paths-filter
 * matching (`**` crosses `/`, `*` does not). If the block moves or is renamed,
 * the parser fails closed instead of silently selecting the wrong scope.
 *
 * Usage (paths on stdin, one per line):
 *   git diff --name-only origin/main...HEAD | node scripts/ci/ci-plan.mjs --event pull_request
 *   node scripts/ci/ci-plan.mjs --event push --format lines
 *
 * Exported for `scripts/ci/ci-plan.test.mjs`.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT } from "../lib/repo-paths.mjs";

export const WORKFLOW_PATH = ".github/workflows/ci.yml";

/** Bucket names `local-ci.sh` consumes (the workflow also declares `full_tests`). */
const RUNTIME_BUCKETS = Object.freeze(["frontend", "backend_unit", "backend_db", "e2e"]);

/**
 * Parse the `filters: |` literal inside the `changes` job.
 * @param {string} source
 * @returns {Map<string, string[]>}
 */
export function parseFilters(source) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) => /^\s*filters:\s*\|\s*$/.test(line));
  if (start === -1) {
    throw new Error(
      `${WORKFLOW_PATH}: no "filters: |" block found — the changes job moved or was renamed. ` +
        "Update scripts/ci/ci-plan.mjs before relying on local CI scope.",
    );
  }
  const blockIndent = lines[start].match(/^\s*/)[0].length;
  const filters = new Map();
  let bucket = null;

  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === "" || line.trim().startsWith("#")) continue;
    const indent = line.match(/^\s*/)[0].length;
    if (indent <= blockIndent) break;

    const name = line.match(/^\s+([a-z0-9_]+):\s*$/i);
    if (name) {
      bucket = name[1];
      filters.set(bucket, []);
      continue;
    }
    const glob = line.match(/^\s*-\s*'([^']+)'\s*$/);
    if (glob && bucket) filters.get(bucket).push(glob[1]);
  }

  if (filters.size === 0) {
    throw new Error(`${WORKFLOW_PATH}: the filters block parsed to zero buckets`);
  }
  return filters;
}

/**
 * picomatch-compatible-enough glob → RegExp.
 * A double-star followed by a slash matches zero or more directories; a bare
 * double-star matches anything; a single star stays inside one segment. The
 * workflow's globs use no braces or extglobs.
 * @param {string} glob
 */
export function globToRegExp(glob) {
  let out = "^";
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i];
    if (char === "*") {
      if (glob[i + 1] === "*") {
        if (glob[i + 2] === "/") {
          out += "(?:.*/)?";
          i += 2;
        } else {
          out += ".*";
          i += 1;
        }
      } else {
        out += "[^/]*";
      }
    } else if (char === "?") {
      out += "[^/]";
    } else if ("\\^$+{}()|[]".includes(char)) {
      out += `\\${char}`;
    } else {
      out += char;
    }
  }
  return new RegExp(`${out}$`);
}

/**
 * @param {{ files: string[], event?: "pull_request"|"push"|string, source?: string }} options
 * @returns {{ buckets: Record<string, boolean>, testScope: "full"|"changed", matched: string[] }}
 */
export function plan({ files, event = "pull_request", source } = {}) {
  const workflow = source ?? fs.readFileSync(path.join(ROOT, WORKFLOW_PATH), "utf8");
  const filters = parseFilters(workflow);
  const onPush = event !== "pull_request";
  const matchCache = new Map();
  const matches = (glob) => {
    if (!matchCache.has(glob)) matchCache.set(glob, globToRegExp(glob));
    return matchCache.get(glob);
  };

  const hit = (name) =>
    (filters.get(name) ?? []).some((glob) => files.some((file) => matches(glob).test(file)));

  const buckets = {};
  for (const name of RUNTIME_BUCKETS) {
    // A push/non-PR run executes every job regardless of paths (workflow `if:`),
    // so mirror that: all buckets are true and the scope is full.
    buckets[name] = onPush || hit(name);
  }

  const fullTests = onPush || hit("full_tests");
  return {
    buckets,
    testScope: fullTests ? "full" : "changed",
    matched: files.filter((file) =>
      (filters.get("full_tests") ?? []).some((g) => matches(g).test(file)),
    ),
  };
}

/** Parse argv (no dependency; the script is invoked by bash and by tests). */
function parseArgs(argv) {
  const options = { event: "pull_request", format: "json", files: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--event") options.event = argv[++i];
    else if (arg === "--format") options.format = argv[++i];
    else if (arg === "--file") options.files = fs.readFileSync(argv[++i], "utf8").split(/\r?\n/);
    else if (arg === "-h" || arg === "--help") {
      console.log(
        [
          "Usage: node scripts/ci/ci-plan.mjs [--event pull_request|push] [--format json|lines] [--file <paths>]",
          "",
          "Reads changed paths from stdin (one per line) unless --file is given.",
          "lines format: '<testScope> <frontend> <backend_unit> <backend_db> <e2e>' (1/0).",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  let files = options.files;
  if (files === null) {
    files = fs.readFileSync(0, "utf8").split(/\r?\n/);
  }
  const cleaned = files.map((file) => file.trim()).filter(Boolean);
  const result = plan({ files: cleaned, event: options.event });

  if (options.format === "lines") {
    const flags = RUNTIME_BUCKETS.map((name) => (result.buckets[name] ? "1" : "0"));
    process.stdout.write(`${result.testScope} ${flags.join(" ")}\n`);
    return;
  }
  process.stdout.write(
    `${JSON.stringify({ event: options.event, files: cleaned.length, ...result }, null, 2)}\n`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(`ci-plan: ${error.message}`);
    process.exitCode = 2;
  }
}
