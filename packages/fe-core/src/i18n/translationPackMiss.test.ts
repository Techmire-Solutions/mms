import { beforeAll, describe, expect, it, vi } from "vitest";
import { hasTranslationKey } from "@mms/contracts";
import { ensureEnglishPackForKey } from "./translationContextHelpers";

/**
 * `TranslationContext` resolves a `t()` miss through `ensureEnglishPackForKey`.
 * Before this resolver existed it always loaded the full module dictionary, so a
 * single missing string on the Home surface added 91.7 KiB brotli to the
 * dashboard payload (`perf/SCORE-MODEL.md` §8).
 *
 * The real English cache is pre-populated with the full dictionary by the test
 * setup (`src/test/setup.ts`), which would hide every miss, so this file mocks
 * the cache: `hasTranslationKey`/`mergeLanguagePack` operate on a counter-backed
 * set and the full pack import increments `fullPackLoads`. Reaching that import
 * for a covered key is the failure this test exists to catch.
 */
const state = vi.hoisted(() => ({ fullPackLoads: 0, cache: new Set<string>() }));

vi.mock("@mms/contracts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/contracts")>();
  return {
    ...actual,
    hasTranslationKey: (key: string) => state.cache.has(key),
    mergeLanguagePack: (_language: string, dictionary: Record<string, unknown>) => {
      for (const key of Object.keys(dictionary)) state.cache.add(key);
    },
    registerLanguagePack: () => undefined,
  };
});

vi.mock("@mms/contracts/translations/en-modules", () => {
  state.fullPackLoads += 1;
  return { APP_TRANSLATIONS_EN_MODULES: { "test.fullPackOnly": "Full pack only" } };
});

vi.spyOn(console, "warn").mockImplementation(() => undefined);

describe("ensureEnglishPackForKey", () => {
  let sessionsOnlyKey = "";

  beforeAll(async () => {
    const [sessions, dashboard] = await Promise.all([
      import("@mms/contracts/translations/en-sessions-modules"),
      import("@mms/contracts/translations/en-dashboard-modules"),
    ]);
    const sessionsDictionary = sessions.APP_TRANSLATIONS_EN_SESSIONS_MODULES as Record<
      string,
      string
    >;
    const dashboardDictionary = dashboard.APP_TRANSLATIONS_EN_DASHBOARD_MODULES as Record<
      string,
      string
    >;
    sessionsOnlyKey =
      Object.keys(sessionsDictionary).find(
        (key) => key.startsWith("sessions.") && dashboardDictionary[key] === undefined,
      ) ?? "";
    expect(sessionsOnlyKey).not.toBe("");
  });

  it("loads only the owning subset for a covered key", async () => {
    expect(hasTranslationKey(sessionsOnlyKey)).toBe(false);

    await ensureEnglishPackForKey(sessionsOnlyKey);

    expect(hasTranslationKey(sessionsOnlyKey)).toBe(true);
    expect(state.fullPackLoads).toBe(0);
  });

  it("falls back to the full module pack for a key no subset owns", async () => {
    await ensureEnglishPackForKey("not.a.real.prefix.key");

    expect(state.fullPackLoads).toBe(1);
    expect(hasTranslationKey("test.fullPackOnly")).toBe(true);
  });

  it("caches loaded packs so a repeated miss does not refetch", async () => {
    const before = state.fullPackLoads;
    await ensureEnglishPackForKey(sessionsOnlyKey);
    await ensureEnglishPackForKey("not.a.real.prefix.key");
    expect(state.fullPackLoads).toBe(before);
  });
});
