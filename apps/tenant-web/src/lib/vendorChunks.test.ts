import { describe, expect, it } from "vitest";
import { VENDOR_CHUNK_GROUPS, manualVendorChunk, rolldownChunkGroups } from "./vendorChunks";

describe("vendorChunks SSOT", () => {
  it("keeps chunk names unique", () => {
    const names = VENDOR_CHUNK_GROUPS.map((group) => group.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("derives the Rolldown groups from the same table (no drift)", () => {
    expect(rolldownChunkGroups().map((group) => group.name)).toEqual(
      VENDOR_CHUNK_GROUPS.map((group) => group.name),
    );
    // Same regex/priority instances — the two configs cannot diverge.
    rolldownChunkGroups().forEach((group, index) => {
      expect(group.test).toBe(VENDOR_CHUNK_GROUPS[index].test);
      expect(group.priority).toBe(VENDOR_CHUNK_GROUPS[index].priority);
    });
  });

  it("maps representative module ids to their vendor chunk", () => {
    const cases: Array<[string, string]> = [
      ["/repo/node_modules/react/index.js", "vendor-react"],
      ["/repo/node_modules/react-dom/client.js", "vendor-react"],
      ["/repo/node_modules/react-router-dom/dist/index.js", "vendor-react"],
      ["/repo/node_modules/@tanstack/react-query/build/index.js", "vendor-query"],
      ["/repo/node_modules/@tanstack/react-virtual/dist/index.js", "vendor-virtual"],
      ["/repo/node_modules/react-easy-crop/index.js", "vendor-crop"],
      ["/repo/node_modules/lucide-react/dist/lucide-react.js", "vendor-ui-core"],
      ["/repo/node_modules/@radix-ui/react-slot/dist/index.js", "vendor-ui-core"],
      ["/repo/node_modules/@radix-ui/react-checkbox/dist/index.js", "vendor-ui-form"],
      ["/repo/node_modules/@radix-ui/react-dialog/dist/index.js", "vendor-ui-dialog"],
      ["/repo/node_modules/@radix-ui/react-alert-dialog/dist/index.js", "vendor-ui-dialog"],
      ["/repo/node_modules/framer-motion/dist/index.js", "vendor-motion"],
      ["/repo/node_modules/recharts/es6/index.js", "vendor-charts"],
      ["/repo/node_modules/d3-scale/src/index.js", "vendor-charts"],
      ["/repo/node_modules/use-sync-external-store/shim/with-selector.js", "vendor-react"],
      ["/repo/node_modules/zod/v4/index.js", "vendor-validation"],
      ["/repo/node_modules/@ts-rest/core/index.js", "vendor-validation"],
      ["/repo/packages/contracts/dist/i18n/appTranslationsEnCore.js", "mms-i18n-en"],
      [
        "/repo/packages/contracts/dist/i18n/appTranslationsEnCoreDeferred.js",
        "mms-i18n-en-core-deferred",
      ],
      ["/repo/packages/contracts/dist/i18n/appTranslationsEnModules.js", "mms-i18n-en-modules"],
      ["/repo/packages/contracts/dist/i18n/appTranslationsAr.js", "mms-i18n-ar"],
      ["/repo/packages/contracts/dist/i18n/appTranslationsUr.js", "mms-i18n-ur"],
      ["/repo/packages/contracts/dist/i18n/appTranslationsFa.js", "mms-i18n-fa"],
    ];
    for (const [id, expected] of cases) {
      expect(manualVendorChunk(id), id).toBe(expected);
    }
  });

  it("keeps shared Radix internals out of the lazily loaded form widgets", () => {
    for (const pkg of [
      "utils",
      "react-primitive",
      "react-context",
      "react-presence",
      "react-id",
      "react-collection",
      "react-direction",
      "react-use-controllable-state",
      "react-use-size",
    ]) {
      const id = `/repo/node_modules/@radix-ui/${pkg}/dist/index.mjs`;
      expect(manualVendorChunk(id), id).toBe("vendor-ui-base");
    }
    expect(manualVendorChunk("/repo/node_modules/@radix-ui/react-slider/dist/index.mjs")).toBe(
      "vendor-ui-form",
    );
  });

  it("handles Windows path separators", () => {
    expect(manualVendorChunk("C:\\repo\\node_modules\\react\\index.js")).toBe("vendor-react");
    expect(
      manualVendorChunk("C:\\repo\\packages\\contracts\\dist\\i18n\\appTranslationsEnCore.js"),
      manualVendorChunk(
        "C:\\repo\\packages\\contracts\\dist\\i18n\\appTranslationsEnCoreDeferred.js",
      ),
    ).toBe("mms-i18n-en");
  });

  it("returns undefined for app code and unmatched modules", () => {
    expect(manualVendorChunk("/repo/src/main.tsx")).toBeUndefined();
    expect(manualVendorChunk("/repo/node_modules/some-other-lib/index.js")).toBeUndefined();
  });
});
