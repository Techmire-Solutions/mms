#!/usr/bin/env node
/**
 * Reports the first-visit JavaScript closure of a built app route.
 *
 * A route's *dynamic* import is lazy, but everything that chunk statically
 * imports must be downloaded and executed before that route can paint. With
 * `modulePreload` enabled the browser fetches that whole closure in parallel,
 * so its byte size — not its depth — is what bounds time-to-paint.
 *
 * The Lighthouse gates in this repo only audit the unauthenticated entry shell
 * (CI has no backend session), so the authenticated Home route has no measured
 * budget. This script makes the closures comparable and cheap to diff, and it is
 * the data source for two consumers:
 *
 *   - `scripts/check-boot-closure.mjs` — the CI ratchet over these numbers.
 *   - `scripts/perf/run-lighthouse.mjs` — records the graph next to each report.
 *
 *   pnpm --filter mms-tenant-web build
 *   node scripts/report-boot-closure.mjs [--json] [apps/tenant-web]
 *
 * Output is deterministic for a build, which is what makes it a useful
 * regression signal even without a browser.
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Manifest keys for the tenant Home route: the scope provider plus its page. */
export const TENANT_HOME_ROOTS = [
  "src/providers/AnalyticsHostScope.tsx",
  "../../packages/modules/analytics/src/frontend/tenant/index.ts",
];

/**
 * The groups the ratchet and the reports agree on.
 *
 * `includeEntry` prepends `index.html`: a route chunk cannot boot without the
 * entry, so counting a route alone under-reports the bytes Lighthouse bills.
 * `reportTier` is the exception on purpose — it is the graph `ReportTierGate`
 * fetches *after* first paint, so it is measured on its own and must never
 * appear inside `home` (asserted by the gate).
 */
export const BOOT_CLOSURE_GROUPS = [
  {
    name: "entry",
    label: "entry shell (index.html)",
    roots: ["index.html"],
    includeEntry: false,
  },
  {
    name: "authenticated",
    label: "authenticated shell",
    roots: ["src/tenant/components/layout/AppLayout.tsx"],
    includeEntry: true,
  },
  {
    name: "home",
    label: "home dashboard",
    roots: TENANT_HOME_ROOTS,
    includeEntry: false,
  },
  {
    name: "reportTier",
    label: "report tier (deferred)",
    roots: ["src/providers/analyticsReportBindings.ts"],
    includeEntry: false,
  },
];

/**
 * Transitive closure of a route's *static* imports.
 *
 * `dynamicImports` are deliberately not followed: each one is a separate route
 * chunk that the browser only fetches when that route renders.
 */
export function staticClosure(manifest, roots) {
  const seen = new Set();
  const stack = [...roots];
  while (stack.length > 0) {
    const key = stack.pop();
    if (seen.has(key)) continue;
    const entry = manifest[key];
    if (!entry) continue;
    seen.add(key);
    for (const dependency of entry.imports ?? []) stack.push(dependency);
  }
  return seen;
}

/** Aggregates a closure into the numbers that matter: chunk count and bytes. */
export function summarizeClosure(manifest, roots, sizeOf) {
  const keys = staticClosure(manifest, roots);
  const files = [...new Set([...keys].map((key) => manifest[key].file).filter(Boolean))];
  const bytes = files.reduce((total, file) => total + sizeOf(file), 0);
  return { chunks: files.length, bytes, files };
}

/** Compressed size of an emitted asset, falling back to the raw file. */
export function compressedSize(distDir, file) {
  for (const suffix of [".br", ".gz"]) {
    const candidate = path.join(distDir, file + suffix);
    if (existsSync(candidate)) return statSync(candidate).size;
  }
  const raw = path.join(distDir, file);
  return existsSync(raw) ? statSync(raw).size : 0;
}

/**
 * Measures every group for one build.
 *
 * `sizeOf` is injectable so tests can price a synthetic manifest without writing
 * a build. A group whose manifest roots are missing is reported as `skipped`
 * rather than counted as zero bytes — a renamed page would otherwise look like a
 * large win.
 */
export function bootClosureReport({ distDir, sizeOf, groups = BOOT_CLOSURE_GROUPS }) {
  const manifestPath = path.join(distDir, ".vite/manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`No build manifest at ${manifestPath}. Build the app first.`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const price = sizeOf ?? ((file) => compressedSize(distDir, file));

  const result = {};
  for (const group of groups) {
    const roots = group.includeEntry ? ["index.html", ...group.roots] : group.roots;
    const missing = roots.filter((root) => !manifest[root]);
    if (missing.length > 0) {
      result[group.name] = { label: group.label, skipped: missing };
      continue;
    }
    const { chunks, bytes, files } = summarizeClosure(manifest, roots, price);
    const largest = files
      .map((file) => ({ file, bytes: price(file) }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 15);
    result[group.name] = { label: group.label, chunks, bytes, files, largest };
  }
  return { manifest, report: result };
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const target = args.find((arg) => !arg.startsWith("--")) ?? "apps/tenant-web";
  const distDir = path.join(REPO_ROOT, target, "dist");

  if (!existsSync(path.join(distDir, ".vite/manifest.json"))) {
    console.error(`No build manifest at ${distDir}/.vite/manifest.json. Build the app first.`);
    process.exitCode = 1;
    return;
  }

  const { report } = bootClosureReport({ distDir });
  if (json) {
    process.stdout.write(
      `${JSON.stringify(
        Object.fromEntries(
          Object.entries(report).map(([name, group]) => [
            name,
            {
              chunks: group.chunks ?? 0,
              bytes: group.bytes ?? 0,
              skipped: group.skipped ?? null,
            },
          ]),
        ),
        null,
        2,
      )}\n`,
    );
    return;
  }

  console.log(`${target} — first-visit JS closure (brotli)\n`);
  for (const [name, group] of Object.entries(report)) {
    if (group.skipped) {
      console.log(
        `  ${group.label.padEnd(28)} skipped (not in manifest: ${group.skipped.join(", ")})`,
      );
      continue;
    }
    console.log(
      `  ${group.label.padEnd(28)} ${String(group.chunks).padStart(4)} chunks  ${formatKb(group.bytes)}`,
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
