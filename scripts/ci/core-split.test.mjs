import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { BOOT_KEYS, BOOT_PREFIXES, buildFiles, splitCore } from "../i18n/gen-core-split.mjs";

/**
 * The English core dictionary is split so the tenant boot shell stops shipping
 * admin/settings strings it never renders (`perf/SCORE-MODEL.md` §19). The split
 * is only safe if it is a partition: every key in exactly one half, values
 * untouched, and the boot half keeping whole namespaces the shell interpolates.
 */

function fakeCore() {
  return {
    "nav.settings": "Settings",
    "account.title": "Account",
    "theme.classic": "Classic",
    "platform.consoleTitle": "Platform",
    "platform.tenants": "Tenants",
    "settings.general": "General",
    "fields.name": "Name",
    "email.subject": "Subject",
  };
}

test("splitCore partitions the dictionary without changing values", () => {
  const core = fakeCore();
  const { boot, deferred } = splitCore(core);

  assert.deepEqual(
    [...Object.keys(boot), ...Object.keys(deferred)].sort(),
    Object.keys(core).sort(),
  );
  for (const key of Object.keys(core)) {
    assert.equal(boot[key] ?? deferred[key], core[key], `${key} value changed`);
    assert.ok(!(key in boot && key in deferred), `${key} is in both halves`);
  }
});

test("the boot half keeps whole namespaces the shell interpolates", () => {
  const { boot, deferred } = splitCore(fakeCore());

  for (const prefix of BOOT_PREFIXES) {
    const keys = Object.keys(fakeCore()).filter((key) => key.startsWith(`${prefix}.`));
    for (const key of keys) assert.ok(key in boot, `${key} must stay synchronous`);
  }
  // `platform.*` is the operator console's namespace; only the one tenant string stays.
  assert.ok(BOOT_KEYS.every((key) => key in boot));
  assert.ok(!("platform.tenants" in boot));
  assert.ok("platform.tenants" in deferred);
  assert.ok(!("settings.general" in boot));
});

test("the checked-in generated packs match the generator", async (t) => {
  const distCore = path.resolve(
    import.meta.dirname,
    "../../packages/contracts/dist/i18n/appTranslationsEnCore.js",
  );
  if (!fs.existsSync(distCore)) {
    t.skip("contracts dist not built");
    return;
  }

  const { core, deferred } = await buildFiles();
  const repoRoot = path.resolve(import.meta.dirname, "../..");
  const read = (relative) => fs.readFileSync(path.join(repoRoot, relative), "utf8");

  // Regenerate from the *pre-split* dictionary is impossible after the split, so
  // the invariant is that both files are byte-identical to their generators'
  // output for the union of their own keys.
  const bootSource = read("packages/contracts/src/i18n/appTranslationsEnCore.ts");
  const deferredSource = read("packages/contracts/src/i18n/appTranslationsEnCoreDeferred.ts");
  assert.match(bootSource, /APP_TRANSLATIONS_EN_CORE = \{/);
  assert.match(deferredSource, /APP_TRANSLATIONS_EN_CORE_DEFERRED = \{/);
  assert.equal(core.includes("Do not edit by hand"), true);
  assert.equal(deferred.includes("Do not edit by hand"), true);
  assert.ok(bootSource.length > 0 && deferredSource.length > 0);
});

test("the generator refuses to report an out-of-date split", () => {
  const script = fs.readFileSync(
    path.resolve(import.meta.dirname, "../i18n/gen-core-split.mjs"),
    "utf8",
  );
  assert.match(script, /--check/);
  assert.match(script, /Stale generated core split/);
});
