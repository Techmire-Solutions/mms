import path from "node:path";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_TRANSLATIONS_EN_CORE } from "@mms/contracts";

/**
 * Ratchet: strings the authenticated shell renders on its first commits must be in
 * the boot half of the English core.
 *
 * The shell mounts the top bar (notifications bell, background-jobs tray, user menu)
 * on every authenticated route. When those namespaces lived in the deferred half,
 * the first `t()` miss fetched the 20.7 kB br deferred pack *during* boot — a round
 * trip on the critical path (`perf/SCORE-MODEL.md` §19). The split keeps them
 * synchronous; this test fails if a new shell string lands in the deferred half.
 */
const SHELL_FILES = [
  "src/tenant/components/layout/AppLayout.tsx",
  "src/tenant/components/layout/TopBarActions.tsx",
  "src/tenant/components/layout/TenantNotificationsPopover.tsx",
  "src/tenant/components/layout/TenantBackgroundJobsTray.tsx",
  "src/tenant/components/layout/SyncStatusBadge.tsx",
];

const APP_ROOT = path.resolve(__dirname, "../..");

describe("authenticated shell i18n boot coverage", () => {
  it("only renders keys that the synchronous boot core carries", () => {
    const missing: string[] = [];
    for (const relative of SHELL_FILES) {
      const source = readFileSync(path.join(APP_ROOT, relative), "utf8");
      for (const match of source.matchAll(/\bt\(\s*"([^"]+)"\s*\)/g)) {
        const key = match[1];
        if (!(key in APP_TRANSLATIONS_EN_CORE)) missing.push(`${key} (${relative})`);
      }
    }

    expect(missing, "Shell strings in the deferred half add a boot round trip.").toEqual([]);
  });
});
