#!/usr/bin/env node
/**
 * Generates the two halves of the tenant's synchronous English dictionary.
 *
 * `appTranslationsEnCore.ts` started as "entry/login shell keys" but the boot
 * closure only ever references ~100 of its 2,271 keys, and the shell's own chrome
 * (notifications, background jobs, sync status) needed a few more — 30 KiB br was
 * fetched before the shell could paint and mostly never read there. This split keeps
 * the *boot* half synchronous (845 keys) and moves the rest (1,434 keys, 83 KiB raw)
 * behind a dynamic import that the i18n miss-resolver already knows how to request.
 *
 * The keep-list is prefix-based on purpose: any key the shell builds at runtime
 * (`theme.${id}`, `module.${id}`, `global.…`, `branding.…`) must resolve
 * synchronously, so those namespaces stay in the boot half even though only some
 * of their keys are used on the first paints.
 *
 *   node scripts/i18n/gen-core-split.mjs [--check]
 *
 * `--check` fails when either generated file is stale (used by `check:i18n`).
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CORE_PATH = path.join(REPO_ROOT, "packages/contracts/src/i18n/appTranslationsEnCore.ts");
const DEFERRED_PATH = path.join(
  REPO_ROOT,
  "packages/contracts/src/i18n/appTranslationsEnCoreDeferred.ts",
);

/**
 * Namespaces the authenticated shell can render before any lazy route/data
 * arrives. Everything else in the core dictionary is admin/settings surface that
 * only paints after navigation, so it can be fetched on demand.
 */
export const BOOT_PREFIXES = [
  "account",
  "auth",
  "backgroundJobs",
  "branding",
  "common",
  "entry",
  "errors",
  "global",
  "module",
  "nav",
  "notifications",
  "sync",
  "theme",
];

/** `platform.*` belongs to the operator console; the tenant renders one string. */
export const BOOT_KEYS = ["platform.consoleTitle"];

/**
 * Shell strings that the original core/modules split left in the *module* pack.
 * `SyncStatusBadge` renders these on every authenticated route, so without them a
 * miss falls through to the 91 KiB module dictionary
 * (`apps/tenant-web/src/__tests__/shellI18nBootCoverage.test.ts` pins it).
 */
export const EXTRA_BOOT_KEYS = [
  "sync.status.syncingAria",
  "sync.status.syncing",
  "sync.status.errorAria",
  "sync.status.error",
  "sync.status.errorTooltip",
  "sync.status.failedItems",
  "sync.status.clear",
  "sync.status.retry",
];

const MODULES_PATH = path.join(
  REPO_ROOT,
  "packages/contracts/src/i18n/appTranslationsEnModules.ts",
);

export function splitCore(dictionary) {
  const boot = {};
  const deferred = {};
  for (const [key, value] of Object.entries(dictionary)) {
    const prefix = key.split(".")[0];
    if (BOOT_PREFIXES.includes(prefix) || BOOT_KEYS.includes(key)) boot[key] = value;
    else deferred[key] = value;
  }
  return { boot, deferred };
}

const HEADER = (what) =>
  `/**\n * Generated split of appTranslationsEn: ${what}.\n * Do not edit by hand — run \`node scripts/i18n/gen-core-split.mjs\`.\n */\n`;

export function renderPack(name, dictionary, what) {
  const entries = Object.entries(dictionary)
    .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
    .join("\n");
  return `${HEADER(what)}export const ${name} = {\n${entries}\n} as const;\n`;
}

/**
 * Reads a generated pack back out of its source file.
 *
 * The generator must be idempotent: after a build, `dist` only holds the boot
 * half, so deriving from `dist` would re-split the boot half and empty the
 * deferred file. The union of both checked-in source packs is the whole core.
 */
export function readGeneratedPack(source) {
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start < 0 || end < 0) return {};
  const body = source.slice(start + 1, end).replace(/,\s*$/, "");
  return JSON.parse(`{${body}}`);
}

export async function buildFiles() {
  const fromSource = [CORE_PATH, DEFERRED_PATH]
    .filter((file) => fs.existsSync(file))
    .map((file) => readGeneratedPack(fs.readFileSync(file, "utf8")));
  const core = Object.assign({}, ...fromSource);
  // Shell keys that live in the module pack: pull them into the boot half.
  const modules = fs.existsSync(MODULES_PATH)
    ? readGeneratedPack(fs.readFileSync(MODULES_PATH, "utf8"))
    : {};
  for (const key of EXTRA_BOOT_KEYS) {
    if (modules[key] !== undefined) core[key] = modules[key];
  }
  const { boot, deferred } = splitCore(core);
  return {
    core: renderPack("APP_TRANSLATIONS_EN_CORE", boot, "the boot shell (synchronous)"),
    deferred: renderPack(
      "APP_TRANSLATIONS_EN_CORE_DEFERRED",
      deferred,
      "admin/settings surfaces (loaded on demand)",
    ),
    counts: { boot: Object.keys(boot).length, deferred: Object.keys(deferred).length },
  };
}

async function main() {
  const files = await buildFiles();
  const { counts } = files;
  const { boot, deferred } = splitCore(
    Object.assign(
      {},
      ...[CORE_PATH, DEFERRED_PATH]
        .filter((file) => fs.existsSync(file))
        .map((file) => readGeneratedPack(fs.readFileSync(file, "utf8"))),
    ),
  );
  const rawKiB = (object) => Buffer.byteLength(JSON.stringify(object)) / 1024;

  if (process.argv.includes("--check")) {
    const stale = [
      [CORE_PATH, files.core],
      [DEFERRED_PATH, files.deferred],
    ].filter(
      ([file, expected]) => !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== expected,
    );
    if (stale.length > 0) {
      console.error(
        `✗ Stale generated core split: ${stale.map(([file]) => path.relative(REPO_ROOT, file)).join(", ")}\n` +
          "  Run: node scripts/i18n/gen-core-split.mjs",
      );
      process.exit(1);
    }
    console.log("✓ English core split is up to date");
    return;
  }

  fs.writeFileSync(CORE_PATH, files.core);
  fs.writeFileSync(DEFERRED_PATH, files.deferred);
  console.log(
    `✓ English core split: ${counts.boot} boot keys (${rawKiB(boot).toFixed(1)} KiB raw), ` +
      `${counts.deferred} deferred keys (${rawKiB(deferred).toFixed(1)} KiB raw)`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
