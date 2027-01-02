#!/usr/bin/env node
/**
 * Runs only the tests a change can affect. Used by pull-request CI and `local-ci.sh`;
 * pushes to main always run the full suites, and deploy.yml promotes only those runs.
 *
 * Usage:
 *   node scripts/ci/affected-tests.mjs plan --base <ref> [--scope full|changed] [--format github|lines]
 *   node scripts/ci/affected-tests.mjs run  --base <ref> --group frontend|backend|modules [--concurrency N]
 *
 * `plan` prints `test_scope`, `db`, `db_concurrency` and `runtime`; it keeps `full` when a
 * config or dependency change asked for it, or when more than half the suites are affected.
 */
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT } from "../lib/repo-paths.mjs";
import { ModuleGraph } from "./affected/module-graph.mjs";
import { selectTests } from "./affected/select-tests.mjs";

/** Apps whose changed files must meet a coverage floor (check-changed-coverage.mjs reads the report). */
const COVERED_APPS = ["apps/tenant-web", "apps/platform-web", "apps/api"];
const CONTRACTS = "packages/contracts";
const NOT_RUNTIME = /\.(test|spec)\.tsx?$|(^|\/)(__tests__|test)\/|\.(md|mdx|txt)$/;
const CONCURRENCY_SUITES = "scripts/ci/run-concurrency-suite.mjs";

function git(...args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });
}

const lines = (text) => text.split("\n").filter(Boolean);

/** Committed, staged, unstaged and untracked changes relative to the merge base. */
export function readChange(baseRef) {
  // Fails loudly on an unknown base: an empty diff would select nothing and pass.
  const base = git("merge-base", baseRef, "HEAD").trim();
  const untracked = lines(git("ls-files", "--others", "--exclude-standard"));
  const changed = [
    ...new Set([...lines(git("diff", "--name-only", "--no-renames", base)), ...untracked]),
  ];
  const tracked = lines(git("ls-files", "apps", "packages"));
  const files = [...tracked, ...untracked.filter((file) => /^(apps|packages)\//.test(file))];
  return {
    changed,
    files: files.filter((file) => fs.existsSync(path.join(ROOT, file))),
    before: (file) => {
      try {
        return git("show", `${base}:${file}`);
      } catch {
        return null;
      }
    },
  };
}

export function buildPlan({ selection, changed, scope, concurrencySource }) {
  const full = scope === "full" ? "configuration or dependency change" : selection.full;
  const db = selection.groups?.db ?? [];
  const repeated = db.some(({ file }) => concurrencySource.includes(path.posix.basename(file)));
  return {
    test_scope: full ? "full" : "changed",
    db: Boolean(full) || db.length > 0,
    db_concurrency: Boolean(full) || repeated || changed.includes(CONCURRENCY_SUITES),
    runtime: Boolean(full) || changed.some((file) => !NOT_RUNTIME.test(file)),
    reason: full || `${selection.count} of ${selection.total} unit test files are affected`,
  };
}

/** One Vitest run per package config, so each keeps its own environment and setup. */
export function buildRuns(tests, changed) {
  const runs = new Map();
  for (const { dir, config, local } of tests) {
    const key = `${dir}|${config}`;
    if (!runs.has(key)) runs.set(key, { dir, config, files: [], args: [] });
    runs.get(key).files.push(local);
  }
  for (const run of runs.values()) {
    if (COVERED_APPS.includes(run.dir)) {
      run.args = [
        "--coverage",
        "--coverage.reporter=json",
        "--coverage.reportsDirectory=coverage-changed",
        ...["lines", "statements", "functions", "branches"].map(
          (metric) => `--coverage.thresholds.${metric}=0`,
        ),
      ];
    }
    // Contracts floors are global and the suite takes seconds: enforce them on the PR,
    // otherwise untested contracts code would first fail on main and block the deploy.
    if (run.dir === CONTRACTS && changed.some((file) => file.startsWith(`${CONTRACTS}/src/`))) {
      run.files = [];
      run.args = ["--coverage"];
    }
  }
  return [...runs.values()].toSorted((a, b) => b.files.length - a.files.length);
}

function runVitest({ dir, config, files, args }) {
  const cwd = path.join(ROOT, dir);
  // Spawned directly (no pnpm/cmd.exe) so long file lists fit Windows' command-line limit.
  const argv = ["node_modules/vitest/vitest.mjs", "run", "--config", config, ...args, ...files];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, argv, { cwd, env: process.env });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", (error) => resolve({ code: 1, output: `${output}\n${error.message}` }));
    child.on("close", (code) => resolve({ code: code ?? 1, output }));
  });
}

async function runGroup({ selection, changed, group, concurrency }) {
  for (const app of COVERED_APPS) {
    if (selection.groups[group].some(({ dir }) => dir === app)) {
      fs.rmSync(path.join(ROOT, app, "coverage-changed"), { recursive: true, force: true });
    }
  }
  const queue = buildRuns(selection.groups[group], changed);
  const failed = [];
  const worker = async () => {
    for (let run = queue.shift(); run; run = queue.shift()) {
      const label = `${run.dir} (${run.config}, ${run.files.length || "all"} files)`;
      const { code, output } = await runVitest(run);
      console.log(`\n${code === 0 ? "✓" : "✗"} ${label}\n${output}`);
      if (code !== 0) failed.push(label);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (failed.length > 0) console.error(`\n✗ Affected tests failed:\n  ${failed.join("\n  ")}`);
  return failed.length === 0;
}

function option(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : process.argv[at + 1];
}

async function main() {
  const command = process.argv[2];
  const base = option("base");
  if (!base || !["plan", "run"].includes(command)) {
    throw new Error("usage: affected-tests.mjs plan|run --base <ref> (see the file header)");
  }
  const { changed, files, before } = readChange(base);
  const selection = selectTests({ graph: new ModuleGraph({ root: ROOT, files }), changed, before });

  if (command === "run") {
    const group = option("group");
    if (!["frontend", "backend", "modules"].includes(group)) {
      throw new Error(`unknown --group: ${group}`);
    }
    if (!selection.groups) throw new Error(`cannot select tests: ${selection.full}`);
    const concurrency = Number(option("concurrency", "2"));
    if (!(await runGroup({ selection, changed, group, concurrency }))) process.exitCode = 1;
    return;
  }

  const plan = buildPlan({
    selection,
    changed,
    scope: option("scope", "changed"),
    concurrencySource: fs.readFileSync(path.join(ROOT, CONCURRENCY_SUITES), "utf8"),
  });
  console.error(`Test scope: ${plan.test_scope} — ${plan.reason}`);
  const keys = ["test_scope", "db", "db_concurrency", "runtime"];
  process.stdout.write(
    option("format", "github") === "lines"
      ? `${keys.map((key) => (key === "test_scope" ? plan[key] : Number(plan[key]))).join(" ")}\n`
      : keys.map((key) => `${key}=${plan[key]}\n`).join(""),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::affected-tests: ${error.message}`);
    process.exitCode = 1;
  });
}
