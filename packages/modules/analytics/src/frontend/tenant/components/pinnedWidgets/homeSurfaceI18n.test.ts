import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { APP_TRANSLATIONS_EN_CORE } from "@mms/contracts";
import { APP_TRANSLATIONS_EN_CORE_DEFERRED } from "@mms/contracts/translations/en-core-deferred";
import { APP_TRANSLATIONS_EN_DASHBOARD_MODULES } from "@mms/contracts/translations/en-dashboard-modules";

/**
 * Ratchet: every string the **Home pinned-widget surface** asks for must already be
 * in the core or dashboard pack.
 *
 * `TranslationContext` treats a `t("key")` that resolves to itself (and is absent
 * from the loaded cache) as a signal to load the *full* 91 KiB module pack. On the
 * authenticated landing dashboard that fired right after the widgets mounted and
 * added ~530 ms of simulated LCP to the Home route, for three strings.
 *
 * The dashboard pack is what `/` preloads, so a key that only exists in a per-domain
 * pack (`sessions`, `contacts`, …) is not enough: this test deliberately checks the
 * exact packs available on Home.
 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SURFACE_FILES = [path.resolve(HERE, "../../components/SessionReportDashboardWidgets.tsx")];

/**
 * Packs a Home miss can reach without the 91 KiB module dictionary: the boot core,
 * the deferred core (admin/settings strings, fetched on demand by the miss
 * resolver) and the dashboard pack `/` preloads.
 */
const HOME_AVAILABLE = {
  ...APP_TRANSLATIONS_EN_CORE,
  ...APP_TRANSLATIONS_EN_CORE_DEFERRED,
  ...APP_TRANSLATIONS_EN_DASHBOARD_MODULES,
};

function collectSourceFiles(dir: string, acc: string[]): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith(".") || entry === "node_modules") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectSourceFiles(full, acc);
      continue;
    }
    if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) continue;
    acc.push(full);
  }
  return acc;
}

/** Literal keys passed to `t("…")` — dynamic keys cannot be checked statically. */
function literalTranslationKeys(source: string): string[] {
  const keys: string[] = [];
  const pattern = /\bt\(\s*"([^"]+)"\s*\)/g;
  for (const match of source.matchAll(pattern)) keys.push(match[1]);
  return keys;
}

describe("Home pinned-widget i18n surface", () => {
  it("only references keys the Home route can resolve below the module dictionary", () => {
    const available = new Set(Object.keys(HOME_AVAILABLE));

    const files = [...SURFACE_FILES, ...collectSourceFiles(HERE, [])].filter((file) => {
      try {
        return statSync(file).isFile();
      } catch {
        return false;
      }
    });

    const missing = new Map<string, string>();
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const key of literalTranslationKeys(source)) {
        if (available.has(key)) continue;
        missing.set(key, path.relative(HERE, file));
      }
    }

    expect(
      [...missing].map(([key, file]) => `${key} (${file})`),
      "These Home-surface keys would fall through to the 91 KiB module dictionary " +
        "(add them to the dashboard pack or the boot core).",
    ).toEqual([]);
  });
});
