import { describe, expect, it } from "vitest";
import type { AppTranslationKey } from "@mms/contracts";
import { APP_TRANSLATIONS_EN } from "@mms/contracts/translations/en";
import { APP_TRANSLATIONS_AR } from "@mms/contracts/translations/ar";
import { APP_TRANSLATIONS_UR } from "@mms/contracts/translations/ur";
import { APP_TRANSLATIONS_FA } from "@mms/contracts/translations/fa";
import { defaultUsersExportColumns } from "./useUsersExportActions";

describe("defaultUsersExportColumns", () => {
  const packs: Array<[string, Record<string, string>]> = [
    ["en", APP_TRANSLATIONS_EN],
    ["ar", APP_TRANSLATIONS_AR],
    ["ur", APP_TRANSLATIONS_UR],
    ["fa", APP_TRANSLATIONS_FA],
  ];

  it.each(packs)(
    "resolves non-empty localized labels without key fallback for %s",
    (_locale, pack) => {
      const t = (key: AppTranslationKey) => pack[key] ?? key;
      const cols = defaultUsersExportColumns(t);
      expect(cols.length).toBeGreaterThanOrEqual(12);
      for (const col of cols) {
        expect(col.label.trim().length).toBeGreaterThan(0);
        expect(col.label).not.toMatch(/^users\./);
      }
    },
  );

  it("merges custom columns without duplicating base ids", () => {
    const t = (key: AppTranslationKey) => APP_TRANSLATIONS_EN[key] ?? key;
    const cols = defaultUsersExportColumns(t, [
      { id: "department", label: "Department" },
      { id: "email", label: "Duplicate" },
    ]);
    expect(cols.some((c) => c.id === "department" && c.label === "Department")).toBe(true);
    expect(cols.filter((c) => c.id === "email")).toHaveLength(1);
  });
});
