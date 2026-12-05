import { test, expect } from "@playwright/test";

/**
 * Opt-in visual baselines for the platform console entry point.
 * Run with `VISUAL=1 pnpm --filter e2e-tests test:visual`.
 */
test.describe("@visual platform shell baselines", () => {
  test("login desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/platform/login", { waitUntil: "domcontentloaded" });
    await expect(page.locator('input[name="email"], #platform-email').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot("platform-login-desktop.png", { fullPage: true });
  });

  test("login mobile", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/platform/login", { waitUntil: "domcontentloaded" });
    await expect(page.locator('input[name="email"], #platform-email').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot("platform-login-mobile.png", { fullPage: true });
  });
});
