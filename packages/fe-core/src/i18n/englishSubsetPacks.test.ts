import { describe, expect, it } from "vitest";
import {
  ENGLISH_SUBSET_PACKS,
  englishSubsetPack,
  englishSubsetPackForPath,
  englishSubsetPacksForKey,
} from "./englishSubsetPacks";

/**
 * The subset table is the only thing that decides which dictionary a route
 * preloads and which one a `t()` miss fetches. A pack whose declared prefix does
 * not exist in its dictionary would silently fall through to the full 91 KiB
 * module pack, which is the regression this table exists to prevent — so pin the
 * declaration to the real dictionaries instead of to itself.
 */
describe("English subset packs", () => {
  for (const pack of ENGLISH_SUBSET_PACKS) {
    it(`${pack.id}: every declared key prefix exists in the dictionary`, async () => {
      const module = (await pack.load()) as Record<string, Record<string, string> | undefined>;
      const dictionary = module[pack.exportName];
      expect(dictionary, `${pack.id} must export ${pack.exportName}`).toBeTruthy();
      const keys = Object.keys(dictionary ?? {});
      expect(keys.length).toBeGreaterThan(0);
      for (const prefix of pack.keyPrefixes) {
        expect(
          keys.some((key) => key.startsWith(prefix)),
          `${pack.id} declares "${prefix}" but its dictionary has no such key`,
        ).toBe(true);
      }
    });
  }

  it("ids are unique", () => {
    const ids = ENGLISH_SUBSET_PACKS.map((pack) => pack.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("resolves a route to the subset it should preload", () => {
    expect(englishSubsetPackForPath("/")?.id).toBe("dashboard");
    expect(englishSubsetPackForPath("/dashboard")?.id).toBe("dashboard");
    expect(englishSubsetPackForPath("/contacts")?.id).toBe("contacts");
    expect(englishSubsetPackForPath("/contacts/123")?.id).toBe("contacts");
    expect(englishSubsetPackForPath("/accounting")?.id).toBe("finance");
    expect(englishSubsetPackForPath("/finance/invoices")?.id).toBe("finance");
    expect(englishSubsetPackForPath("/question-bank")?.id).toBe("questionBank");
    expect(englishSubsetPackForPath("/settings/branding")?.id).toBe("backup");
    // Not a tenant module route: the caller falls back to the full pack.
    expect(englishSubsetPackForPath("/no-such-route")).toBeUndefined();
  });

  it("looks a pack up by id and rejects unknown ids", () => {
    expect(englishSubsetPack("dashboard").id).toBe("dashboard");
    expect(() => englishSubsetPack("nope")).toThrow(/Unknown English subset pack/);
  });

  it("orders key candidates smallest-first within a shared prefix", () => {
    // `reports.*` is carried by dashboard, enrollments and obligations; Home must
    // try the dashboard pack first.
    expect(englishSubsetPacksForKey("reports.title")[0]?.id).toBe("dashboard");
    // `contacts.*` is carried by several packs; the dedicated (smallest) one wins.
    expect(englishSubsetPacksForKey("contacts.gender.unspecified")[0]?.id).toBe("contacts");
    // `accounting.*` is carried by obligations (smaller) and finance.
    const accounting = englishSubsetPacksForKey("accounting.journal.title").map((pack) => pack.id);
    expect(accounting[0]).toBe("obligations");
    expect(accounting).toContain("finance");
    // No subset owns this prefix: the caller falls back to the full module pack.
    expect(englishSubsetPacksForKey("unknown.prefix.key")).toEqual([]);
  });
});
