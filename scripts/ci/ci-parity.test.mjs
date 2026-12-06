import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

/**
 * Drift guard: every validation command CI runs must exist in the local surface
 * (`local-ci.sh` + `pre-pr-review.sh`) or be explicitly cloud-only.
 *
 * This is the structural fix for the 2026-12-06 failure: the frontend coverage
 * merge lived only in `ci.yml`, so `pnpm ci:local` reported green and the PR went
 * red. A new CI step that nobody can reproduce locally now fails `test:scripts`.
 */

const ROOT = process.cwd();
const CI = path.join(ROOT, ".github/workflows/ci.yml");
const LOCAL_SURFACE = [
  "scripts/ci/local-ci.sh",
  ".agent/skills/mms-code-review/scripts/pre-pr-review.sh",
];

/** Checks that cannot run on a developer machine, each with the reason. */
export const CLOUD_ONLY = new Map([
  [
    "scripts/ci/ci-gate-policy.mjs",
    "validates GitHub job results (needs.* / matrix) — there are no job results locally",
  ],
  ["scripts/ci/package-dist.sh", "release packaging runs on push to main only"],
]);

/** A CI step and the local mechanism that covers it. */
export const EQUIVALENTS = new Map([
  ["scripts/ci/format-changed.sh", "prettier"],
  ["scripts/ci/local-ci.sh", "local CI itself"],
]);

/** Package scripts that wrap a gate script, so a CI step naming the path is covered by the name. */
export function gateByScriptPath() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const map = new Map();
  for (const [name, command] of Object.entries(manifest.scripts ?? {})) {
    if (!/^check:/.test(name)) continue;
    const match = String(command).match(/node\s+(scripts\/[^\s]+)/);
    if (match) map.set(match[1], name);
  }
  return map;
}

export function readLocalSurface() {
  return LOCAL_SURFACE.map((file) => fs.readFileSync(path.join(ROOT, file), "utf8")).join("\n");
}

/** @returns {string[]} checks CI runs that local CI cannot reproduce */
export function findUncovered(source, localText, gatePaths = gateByScriptPath()) {
  const checks = new Set();
  for (const match of source.matchAll(/pnpm\s+(?:run\s+)?(?:-s\s+)?(check:[a-z0-9-]+)/g)) {
    checks.add(match[1]);
  }
  for (const match of source.matchAll(/node\s+(scripts\/[A-Za-z0-9_./-]+\.(?:mjs|sh))/g)) {
    checks.add(match[1]);
  }

  return [...checks]
    .filter((token) => {
      if (CLOUD_ONLY.has(token)) return false;
      if (localText.includes(token)) return false;
      if (EQUIVALENTS.has(token) && localText.includes(EQUIVALENTS.get(token))) return false;
      const gate = gatePaths.get(token);
      return !(gate && localText.includes(gate));
    })
    .sort();
}

test("every CI validation command exists in the local surface", () => {
  const source = fs.readFileSync(CI, "utf8");
  const checks = new Set([
    ...[...source.matchAll(/pnpm\s+(?:run\s+)?(?:-s\s+)?(check:[a-z0-9-]+)/g)].map((m) => m[1]),
    ...[...source.matchAll(/node\s+(scripts\/[A-Za-z0-9_./-]+\.(?:mjs|sh))/g)].map((m) => m[1]),
  ]);
  assert.ok(
    checks.size > 30,
    `expected >30 CI checks, parsed ${checks.size} — the workflow format changed`,
  );
  assert.deepEqual(findUncovered(source, readLocalSurface()), []);
});

test("a new CI-only check fails the guard", () => {
  const source = [
    "jobs:",
    "  ratchets:",
    "    steps:",
    "      - run: pnpm run check:not-covered-anywhere",
    "      - run: node scripts/ci/check-unimplemented.mjs",
  ].join("\n");
  assert.deepEqual(findUncovered(source, "pnpm run check:topology"), [
    "check:not-covered-anywhere",
    "scripts/ci/check-unimplemented.mjs",
  ]);
});

test("the four CI coverage gates are mirrored locally", () => {
  const local = readLocalSurface();
  for (const command of [
    "--filter mms-tenant-web exec vitest run --coverage",
    "--filter mms-platform-web exec vitest run --coverage",
    "--filter mms-api exec vitest run --coverage",
    "--filter @mms/contracts run test:coverage",
    "scripts/ci/check-changed-coverage.mjs",
  ]) {
    assert.ok(local.includes(command), `local CI is missing: ${command}`);
  }
});

test("scope, portability, docs and money gates are wired locally", () => {
  const local = readLocalSurface();
  for (const command of [
    "scripts/ci/ci-plan.mjs",
    "check:path-case",
    "check:docs-paths",
    "check:money-safety",
    "check:secrets -- --tracked",
  ]) {
    assert.ok(local.includes(command), `local CI is missing: ${command}`);
  }
});
