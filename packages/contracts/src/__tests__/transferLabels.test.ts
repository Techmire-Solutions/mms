import { describe, expect, it } from "vitest";
import {
  getAllModuleTransferCoverage,
  localizeImportMappings,
  translateTransferLabel,
} from "../dataTransfer/index.js";
import { ensureAppLanguagePack } from "../i18n/appTranslations.js";
import "../dataTransfer/schemas/index.js";
import { TRANSFER_LABEL_KEYS } from "../dataTransfer/core/transferLabelKeys.js";

const LANGUAGES = ["ar", "ur", "fa"] as const;

function normalizeHeader(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\s_-]+/g, "");
}

describe("transfer label localization", () => {
  it("maps every canonical transfer header and only those headers", () => {
    const labels = new Set<string>();
    for (const entry of getAllModuleTransferCoverage()) {
      for (const field of entry.schema?.fields ?? []) labels.add(field.label);
    }
    expect(Object.keys(TRANSFER_LABEL_KEYS).sort()).toEqual([...labels].sort());
  });

  it("translates a known header and preserves the English label as an alias", async () => {
    await ensureAppLanguagePack("ar");
    expect(translateTransferLabel("Full Name", "ar")).toBe("الاسم الكامل");
    const local = localizeImportMappings<Record<string, unknown>>(
      [{ key: "name", header: "Full Name", aliases: ["Name"] }],
      "ar",
    );
    expect(local[0]).toMatchObject({
      header: "الاسم الكامل",
      aliases: expect.arrayContaining(["Name", "Full Name"]),
    });
  });

  it("never resolves a missing target translation back to a raw translation key", async () => {
    for (const language of LANGUAGES) await ensureAppLanguagePack(language);
    for (const label of Object.keys(TRANSFER_LABEL_KEYS)) {
      for (const language of LANGUAGES) {
        const translated = translateTransferLabel(label, language);
        expect(translated).not.toMatch(/^transfer\.label\./);
      }
    }
  });

  it("keeps localized primary headers unambiguous within each schema", async () => {
    for (const language of LANGUAGES) await ensureAppLanguagePack(language);
    for (const entry of getAllModuleTransferCoverage()) {
      if (!entry.schema) continue;
      for (const language of LANGUAGES) {
        const mappings = localizeImportMappings(entry.schema.importMappings, language);
        const primaryOwners = new Map<string, string>();
        for (const mapping of mappings) {
          const primary = normalizeHeader(mapping.header);
          expect(primaryOwners.has(primary)).toBe(false);
          primaryOwners.set(primary, String(mapping.key));
        }
        for (const mapping of mappings) {
          const primary = normalizeHeader(mapping.header);
          for (const other of mappings) {
            if (other === mapping) continue;
            const recognized = [other.header, ...(other.aliases ?? [])].map(normalizeHeader);
            expect(
              recognized.includes(primary),
              `${entry.moduleId}/${language}: "${mapping.header}" also matches ${String(other.key)}`,
            ).toBe(false);
          }
        }
      }
    }
  });
});
