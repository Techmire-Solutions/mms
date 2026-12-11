import { test } from "node:test";
import assert from "node:assert/strict";

import { findSourceRegressions } from "../lib/code-norms-changed.mjs";
import { isGeneratedTranslationPack } from "../lib/code-norms-measure.mjs";

test("isGeneratedTranslationPack matches generated English split packs only", () => {
  assert.equal(
    isGeneratedTranslationPack("packages/contracts/src/i18n/appTranslationsEnCore.ts"),
    isGeneratedTranslationPack("packages/contracts/src/i18n/appTranslationsEnCoreDeferred.ts"),
    true,
  );
  assert.equal(
    isGeneratedTranslationPack("packages/contracts/src/i18n/appTranslationsEnFinanceModules.ts"),
    true,
  );
  assert.equal(
    isGeneratedTranslationPack("packages/contracts/src/i18n/appTranslationsEnModules.ts"),
    true,
  );
  assert.equal(isGeneratedTranslationPack("packages/contracts/src/i18n/i18n.ts"), false);
  assert.equal(isGeneratedTranslationPack("apps/tenant-web/src/App.tsx"), false);
});

test("findSourceRegressions exempts generated translation packs from hex and line-limit checks", () => {
  const longWithHex = `${Array.from({ length: 305 }, (_, i) => `export const k${i} = "${i}";`).join("\n")}\nexport const colour = "#ffffff";\n`;
  assert.deepEqual(
    findSourceRegressions(
      "packages/contracts/src/i18n/appTranslationsEnCore.ts",
      longWithHex,
      null,
    ),
    [],
  );

  const nonPackFailures = findSourceRegressions(
    "apps/tenant-web/src/Example.ts",
    longWithHex,
    null,
  );
  assert.equal(nonPackFailures.length, 2);
  assert.match(nonPackFailures[0], /Raw hex colour added/);
  assert.match(nonPackFailures[1], /grew past the 300-line hard ceiling/);

  const packWithAny = "export const bad: any = 1;\n";
  const anyFailures = findSourceRegressions(
    "packages/contracts/src/i18n/appTranslationsEnCore.ts",
    packWithAny,
    null,
  );
  assert.equal(anyFailures.length, 1);
  assert.match(anyFailures[0], /Explicit `any`/);
});
