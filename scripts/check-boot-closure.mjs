#!/usr/bin/env node
/**
 * Boot-closure ratchet — the gate that was missing while the authenticated Home
 * graph grew past 1 MiB.
 *
 * `check-bundle-budget.mjs` caps *all* emitted JavaScript (16 MB) and
 * `check-pwa-precache.mjs` caps what the service worker precaches. Neither can
 * see the thing Lighthouse scores: the chunks and bytes the browser fetches and
 * evaluates before the authenticated Home can paint. The production payload
 * measured 1,092 KiB of script across 421 requests while both gates were green,
 * and the same build scored Performance 75 with LCP 5.3 s.
 *
 * Budgets are the post-remediation baseline (brótli, exact emitted `.br` sizes)
 * plus ~5% headroom. Lower them in the PR that improves the numbers; never raise
 * one without re-measuring `perf/BASELINE.md`.
 *
 * Also asserts a structural invariant: the analytics report tier must be reached
 * dynamically. If its chunk ever appears in the Home closure, a static import put
 * ~300 KiB of module collection graph back on the first paint — the regression
 * `perf/SCORE-MODEL.md` §8–§9 describe.
 *
 * Usage:
 *   node scripts/check-boot-closure.mjs [--json]
 *
 * Override for a deliberate change:
 *   BOOT_CLOSURE_HOME_KIB=460 node scripts/check-boot-closure.mjs
 */

import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { bootClosureReport } from "./report-boot-closure.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const distDir = path.join(repoRoot, "apps/tenant-web/dist");

/**
 * Ceilings in KiB of compressed initial bytes and in chunk count. The group
 * definitions are the ones `perf/BASELINE.md` has used since round 6, so the
 * budget stays comparable with the archived rounds.
 * Baseline (2026-12-11, after the i18n subset resolver, report-tier gating and the
 * boot/deferred core split): entry 187 KB / 47 · authenticated 479 KB / 224 ·
 * home 399 KB / 195. React Compiler is opt-in (ADR-027 deferred); enabling it needs
 * a CI-measured A/B and a budget re-baseline.
 * Re-measured 2026-12-18 (CI, PR #628): authenticated 500.3 KiB / 231 after main had reached
 * 499.8 KiB; the authenticated ceiling moved 500 → 502 KiB (see perf/BASELINE.md).
 */
const BUDGETS = {
  entry: {
    kib: Number.parseFloat(process.env.BOOT_CLOSURE_ENTRY_KIB ?? "196"),
    chunks: Number.parseInt(process.env.BOOT_CLOSURE_ENTRY_CHUNKS ?? "52", 10),
  },
  authenticated: {
    kib: Number.parseFloat(process.env.BOOT_CLOSURE_AUTH_KIB ?? "502"),
    chunks: Number.parseInt(process.env.BOOT_CLOSURE_AUTH_CHUNKS ?? "240", 10),
  },
  home: {
    kib: Number.parseFloat(process.env.BOOT_CLOSURE_HOME_KIB ?? "420"),
    chunks: Number.parseInt(process.env.BOOT_CLOSURE_HOME_CHUNKS ?? "205", 10),
  },
};

function fail(message) {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

let report;
let manifest;
try {
  ({ report, manifest } = bootClosureReport({ distDir }));
} catch (error) {
  fail(`${error.message}\nRun \`pnpm --filter mms-tenant-web build\` first.`);
}

const failures = [];
const summary = {};

for (const [group, budget] of Object.entries(BUDGETS)) {
  const measured = report[group];
  if (!measured) {
    failures.push(`Missing group "${group}" in the closure report.`);
    continue;
  }
  if (measured.skipped) {
    failures.push(
      `Group "${group}" roots are not in the manifest (${measured.skipped.join(", ")}). ` +
        "A renamed page must update report-boot-closure.mjs, not silently report 0 bytes.",
    );
    continue;
  }
  const kib = measured.bytes / 1024;
  summary[group] = { chunks: measured.chunks, kib: Number(kib.toFixed(1)) };
  if (kib > budget.kib) {
    failures.push(
      `${group}: ${kib.toFixed(1)} KiB exceeds the ${budget.kib} KiB budget ` +
        `(+${(kib - budget.kib).toFixed(1)} KiB).`,
    );
  }
  if (measured.chunks > budget.chunks) {
    failures.push(`${group}: ${measured.chunks} chunks exceeds the ${budget.chunks} budget.`);
  }
}

// The report tier is deferred by design. Its entry chunk inside the Home closure
// means a static import reintroduced the module collection graph onto first paint.
const REPORT_TIER_STARTER = "src/providers/analyticsReportBindings.ts";
const reportTierStartFile = manifest[REPORT_TIER_STARTER]?.file;
const homeFiles = new Set(report.home?.files ?? []);
if (!reportTierStartFile) {
  // A silent skip here would retire the only guard against the report tier
  // re-entering the boot graph, so a rename must fail the gate.
  failures.push(
    `${REPORT_TIER_STARTER} is not a build-manifest key anymore — update ` +
      "scripts/check-boot-closure.mjs (and the boot-closure report roots) with the new module.",
  );
} else if (homeFiles.has(reportTierStartFile)) {
  failures.push(
    `analyticsReportBindings (${reportTierStartFile}) is inside the Home closure — the report ` +
      "tier must be reached only through ReportTierGate's dynamic import.",
  );
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ summary, budgets: BUDGETS, failures }, null, 2));
} else {
  console.log("\nBoot closure (brotli)\n");
  console.log("group".padEnd(16), "chunks".padStart(7), "brótli".padStart(12));
  for (const [group, measured] of Object.entries(summary)) {
    console.log(
      group.padEnd(16),
      String(measured.chunks).padStart(7),
      `${measured.kib.toFixed(1)} KiB`.padStart(12),
    );
  }
}

if (failures.length > 0) {
  fail(`Boot-closure budget exceeded:\n  - ${failures.join("\n  - ")}`);
}

console.log("\n✓ Boot closure within budget\n");
