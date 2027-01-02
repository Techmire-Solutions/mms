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
      "primitive",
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
    for (const pkg of [
      "react-checkbox",
      "react-label",
      "react-switch",
      "react-slider",
      "react-radio-group",
      "react-select",
    ]) {
      const id = `/repo/node_modules/@radix-ui/${pkg}/dist/index.mjs`;
      expect(manualVendorChunk(id), id).toBe("vendor-ui-form");
    }
    expect(
      manualVendorChunk(
        "/repo/node_modules/.pnpm/@radix-ui+react-select@2.5.2/node_modules/@radix-ui/react-select/dist/index.mjs",
      ),
    ).toBe("vendor-ui-form");
    expect(
      manualVendorChunk(
        "C:\\repo\\node_modules\\.pnpm\\@radix-ui+react-select@2.5.2\\node_modules\\@radix-ui\\react-select\\dist\\index.mjs",
      ),
    ).toBe("vendor-ui-form");
  });

  it("keeps shell overlays and shared overlay internals in vendor-ui above lazy widget groups", () => {
    const priorityOf = (name: string): number => {
      const group = VENDOR_CHUNK_GROUPS.find((entry) => entry.name === name);
      expect(group, name).toBeDefined();
      return group?.priority ?? -1;
    };
    expect(priorityOf("vendor-ui-core")).toBeGreaterThan(priorityOf("vendor-ui-base"));
    expect(priorityOf("vendor-ui-base")).toBeGreaterThan(priorityOf("vendor-ui"));
    expect(priorityOf("vendor-ui")).toBeGreaterThan(priorityOf("vendor-ui-form"));
    expect(priorityOf("vendor-ui")).toBeGreaterThan(priorityOf("vendor-ui-dialog"));

    for (const id of [
      "/repo/node_modules/@radix-ui/react-avatar/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-tooltip/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-popover/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-dropdown-menu/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-tabs/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-menu/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-popper/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-arrow/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-portal/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-focus-guards/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-focus-scope/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-roving-focus/dist/index.mjs",
      "/repo/node_modules/@radix-ui/react-visually-hidden/dist/index.mjs",
      "/repo/node_modules/@floating-ui/dom/dist/floating-ui.dom.mjs",
      "/repo/node_modules/react-remove-scroll/dist/es2015/index.js",
      "/repo/node_modules/aria-hidden/dist/es2015/index.js",
    ]) {
      expect(manualVendorChunk(id), id).toBe("vendor-ui");
    }
    expect(manualVendorChunk("/repo/node_modules/@radix-ui/react-dialog/dist/index.mjs")).toBe(
      "vendor-ui-dialog",
    );
    expect(
      manualVendorChunk("/repo/node_modules/@radix-ui/react-alert-dialog/dist/index.mjs"),
    ).toBe("vendor-ui-dialog");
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
