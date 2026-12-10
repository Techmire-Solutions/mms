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
 * budget. This script makes the two closures comparable and cheap to diff:
 *
 *   pnpm --filter mms-tenant-web build
 *   node scripts/report-boot-closure.mjs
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
function compressedSize(distDir, file) {
  for (const suffix of [".br", ".gz"]) {
    const candidate = path.join(distDir, file + suffix);
    if (existsSync(candidate)) return statSync(candidate).size;
  }
  const raw = path.join(distDir, file);
  return existsSync(raw) ? statSync(raw).size : 0;
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function main() {
  const target = process.argv[2] ?? "apps/tenant-web";
  const distDir = path.join(REPO_ROOT, target, "dist");
  const manifestPath = path.join(distDir, ".vite/manifest.json");
  if (!existsSync(manifestPath)) {
    console.error(`No build manifest at ${manifestPath}. Build the app first.`);
    process.exitCode = 1;
    return;
  }

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const sizeOf = (file) => compressedSize(distDir, file);
  const routes = [
    { label: "entry shell (index.html)", roots: ["index.html"] },
    { label: "authenticated shell", roots: ["src/tenant/components/layout/AppLayout.tsx"] },
    { label: "home dashboard", roots: TENANT_HOME_ROOTS },
  ];

  console.log(`${target} — first-visit JS closure (brotli)\n`);
  for (const { label, roots } of routes) {
    const missing = roots.filter((root) => !manifest[root]);
    if (missing.length > 0) {
      console.log(`  ${label}: skipped (not in manifest: ${missing.join(", ")})`);
      continue;
    }
    const { chunks, bytes } = summarizeClosure(manifest, roots, sizeOf);
    console.log(`  ${label.padEnd(28)} ${String(chunks).padStart(4)} chunks  ${formatKb(bytes)}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
