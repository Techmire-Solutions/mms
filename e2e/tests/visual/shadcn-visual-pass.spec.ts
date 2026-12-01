import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";
import { bootstrapAuthenticatedTenantViaApi } from "../../helpers/tenantApiBootstrap.js";
import type { TenantBootstrapCredentials } from "../../helpers/tenantBootstrap.js";
import { waitForAppShellReady, waitForToastsToClear } from "../../helpers/responsive.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

/**
 * shadcn migration visual pass: viewport screenshots of every tenant module and
 * platform console page at 375 / 768 / 1440 in light and dark.
 *
 * Opt-in only (`MMS_VISUAL_PASS=1`, plus `@local-only` so PR CI skips it): it
 * provisions a workspace and writes images to `MMS_VISUAL_PASS_DIR`
 * (default `e2e/test-results/visual-pass`, gitignored).
 */
const TENANT_ROUTES = [
  ["dashboard", "/"],
  ["contacts", "/contacts"],
  ["students", "/students"],
  ["faculty", "/faculty"],
  ["enrollments", "/enrollments"],
  ["sessions", "/sessions"],
  ["attendance", "/attendance"],
  ["examinations", "/examinations"],
  ["question-bank", "/question-bank"],
  ["finance", "/finance"],
  ["hasanat-cards", "/hasanat-cards"],
  ["accounting", "/accounting"],
  ["obligations", "/obligations"],
  ["tasks", "/tasks"],
  ["messaging", "/messaging"],
  ["workshops", "/workshops"],
  ["users", "/users"],
  ["settings", "/settings"],
  ["profile", "/profile"],
  ["notifications", "/notifications"],
] as const;

const PLATFORM_ROUTES = [
  ["dashboard", "/platform/dashboard"],
  ["workspaces", "/platform/workspaces"],
  ["reports", "/platform/reports"],
  ["consolidation", "/platform/consolidation"],
  ["users", "/platform/users"],
  ["settings", "/platform/settings"],
  ["activity-logs", "/platform/activity-logs"],
  ["system", "/platform/system"],
  ["design-system", "/platform/design-system"],
] as const;

const WIDTHS = [375, 768, 1440] as const;
const SCHEMES = ["light", "dark"] as const;
const OUT_DIR = process.env.MMS_VISUAL_PASS_DIR || path.resolve("test-results/visual-pass");

async function capture(page: Page, origin: string, area: string, name: string, route: string) {
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await page.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" });
      await waitForAppShellReady(page).catch(() => undefined);
      await page.waitForLoadState("networkidle").catch(() => undefined);
      await waitForToastsToClear(page).catch(() => undefined);
      await page.screenshot({
        path: path.join(OUT_DIR, area, `${name}-${width}-${scheme}.png`),
        animations: "disabled",
      });
    }
  }
}

test.describe.serial("shadcn visual pass", { tag: "@local-only" }, () => {
  test.skip(!process.env.MMS_VISUAL_PASS, "Set MMS_VISUAL_PASS=1 to capture screenshots.");

  test("captures tenant modules and platform console", async ({ page }) => {
    test.setTimeout(30 * 60_000);
    mkdirSync(path.join(OUT_DIR, "tenant"), { recursive: true });
    mkdirSync(path.join(OUT_DIR, "platform"), { recursive: true });

    const subdomain = `visual${Date.now()}`;
    const credentials: TenantBootstrapCredentials = {
      subdomain,
      tenantOrigin: `http://${subdomain}.localhost:5173`,
      adminEmail: `admin@${subdomain}.com`,
      adminPassword: "Madrasa@1234",
      changedAdminPassword: "Madrasa@5678",
      platformEmail: `platform-${subdomain}@test.com`,
      platformPassword: "Pa$$w0rd123",
    };
    await bootstrapAuthenticatedTenantViaApi(page, credentials);

    for (const [name, route] of TENANT_ROUTES) {
      await capture(page, credentials.tenantOrigin, "tenant", name, route);
    }

    const platformOrigin = (process.env.PLATFORM_BASE_URL || "http://localhost:5174").replace(
      /\/$/,
      "",
    );
    await page.goto(`${platformOrigin}/platform/dashboard`, { waitUntil: "domcontentloaded" });
    const emailInput = page.locator("#platform-email");
    if (await emailInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await emailInput.fill(credentials.platformEmail);
      await page.fill("#platform-password", credentials.platformPassword);
      await page.click('button[type="submit"]');
      await page.waitForLoadState("networkidle").catch(() => undefined);
    }
    for (const [name, route] of PLATFORM_ROUTES) {
      await capture(page, platformOrigin, "platform", name, route);
    }
  });
});
