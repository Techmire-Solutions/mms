import { expect, test, type Locator, type Page } from "@playwright/test";
import { openFirstDrawer } from "../../helpers/firstOpenDrawer.js";
import { waitForAppShellReady } from "../../helpers/responsive.js";
import { bootstrapAuthenticatedTenantViaApi } from "../../helpers/tenantApiBootstrap.js";
import { seedContacts, seedStudents } from "../../helpers/tenantOperations.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

const temporaryPassword = "Madrasa@1234";
const permanentPassword = "Madrasa@5678";
const platformPassword = "Pa$$w0rd123";
const PLATFORM_ORIGIN = process.env.PLATFORM_BASE_URL || "http://localhost:5174";

const STUDENT_ROW_TEXT = "Muhammad Ali Khan";
const STUDENT_DRAWER_TEXT = "Student Profile";
const WORKSPACE_NAME = "Responsive Shell Madrasa";

async function dialogWidth(dialog: Locator): Promise<number> {
  const box = await dialog.boundingBox();
  if (!box) throw new Error("drawer dialog has no bounding box");
  return Math.round(box.width);
}

async function dialogHeight(dialog: Locator): Promise<number> {
  const box = await dialog.boundingBox();
  if (!box) throw new Error("drawer dialog has no bounding box");
  return Math.round(box.height);
}

async function dragHandle(
  page: Page,
  handle: Locator,
  delta: { x: number; y: number },
): Promise<void> {
  const box = await handle.boundingBox();
  if (!box) throw new Error("resize handle has no bounding box");
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + delta.x, startY + delta.y, { steps: 10 });
  await page.mouse.up();
}

test.describe("Drawer resize", { tag: "@local-only" }, () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a user can resize tenant and platform drawers by mouse and keyboard, with persistence", async ({
    page,
  }, testInfo) => {
    test.setTimeout(300_000);

    const subdomain = `resize${Date.now()}-${testInfo.retry}`;
    const tenantOrigin = `http://${subdomain}.localhost:5173`;
    const platformEmail = `platform-${subdomain}@test.com`;

    await bootstrapAuthenticatedTenantViaApi(page, {
      subdomain,
      tenantOrigin,
      adminEmail: `admin@${subdomain}.com`,
      adminPassword: temporaryPassword,
      changedAdminPassword: permanentPassword,
      platformEmail,
      platformPassword,
    });
    seedContacts(subdomain);
    seedStudents(subdomain);

    await test.step("tenant side drawer: mouse, keyboard, reset and persistence", async () => {
      await page.goto(`${tenantOrigin}/students`, { waitUntil: "domcontentloaded" });
      await waitForAppShellReady(page);

      let dialog = await openFirstDrawer(page, {
        rowText: STUDENT_ROW_TEXT,
        expectedText: STUDENT_DRAWER_TEXT,
      });
      let handle = dialog.locator('[data-slot="drawer-resize-handle"]');
      await expect(handle).toBeVisible();

      expect(await handle.getAttribute("role")).toBe("separator");
      expect(await handle.getAttribute("aria-orientation")).toBe("vertical");
      expect(await handle.getAttribute("aria-label")).toMatch(/resize/i);
      expect(await handle.getAttribute("aria-controls")).toBe(await dialog.getAttribute("id"));

      const initialWidth = await dialogWidth(dialog);
      await expect
        .poll(async () => Number(await handle.getAttribute("aria-valuenow")))
        .toBe(initialWidth);

      // Drag the inner (start) edge left → wider.
      await dragHandle(page, handle, { x: -120, y: 0 });
      const widened = await dialogWidth(dialog);
      expect(widened).toBeGreaterThan(initialWidth + 80);
      const storedWidth = await page.evaluate(() =>
        window.localStorage.getItem("mms.detailDrawer.width.md"),
      );
      expect(storedWidth).not.toBeNull();
      expect(Math.round(Number(storedWidth))).toBe(widened);
      await expect
        .poll(async () => Number(await handle.getAttribute("aria-valuenow")))
        .toBe(widened);

      // Keyboard: arrows resize, Shift is a larger step, Home/End clamp.
      await handle.focus();
      const beforeKey = await dialogWidth(dialog);
      await page.keyboard.press("ArrowLeft");
      await expect.poll(() => dialogWidth(dialog)).toBe(beforeKey + 16);
      await page.keyboard.press("Shift+ArrowLeft");
      await expect.poll(() => dialogWidth(dialog)).toBe(beforeKey + 64);
      await page.keyboard.press("Home");
      await expect.poll(() => dialogWidth(dialog)).toBe(320);
      await page.keyboard.press("End");
      await expect.poll(() => dialogWidth(dialog)).toBe(1392);

      // Double-click resets to the size prop default and clears persistence.
      await handle.dblclick();
      await expect.poll(() => dialogWidth(dialog)).toBe(initialWidth);
      expect(
        await page.evaluate(() => window.localStorage.getItem("mms.detailDrawer.width.md")),
      ).toBeNull();

      // Persist a new width, then reopen and reload.
      await dragHandle(page, handle, { x: 96, y: 0 });
      const resizedWidth = await dialogWidth(dialog);
      expect(resizedWidth).toBeLessThan(initialWidth);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden({ timeout: 10_000 });

      dialog = await openFirstDrawer(page, {
        rowText: STUDENT_ROW_TEXT,
        expectedText: STUDENT_DRAWER_TEXT,
      });
      handle = dialog.locator('[data-slot="drawer-resize-handle"]');
      await expect.poll(() => dialogWidth(dialog)).toBe(resizedWidth);

      await page.reload({ waitUntil: "domcontentloaded" });
      await waitForAppShellReady(page);
      dialog = await openFirstDrawer(page, {
        rowText: STUDENT_ROW_TEXT,
        expectedText: STUDENT_DRAWER_TEXT,
      });
      handle = dialog.locator('[data-slot="drawer-resize-handle"]');
      await expect.poll(() => dialogWidth(dialog)).toBe(resizedWidth);
    });

    await test.step("tenant responsive drawer becomes a resizable bottom sheet at 375px", async () => {
      await page.setViewportSize({ width: 375, height: 800 });

      const sheet = page.getByRole("dialog").last();
      const sheetHandle = sheet.locator('[data-slot="drawer-resize-handle"]');
      await expect(sheetHandle).toHaveAttribute("aria-orientation", "horizontal");
      await expect(sheet).toBeVisible();

      const initialHeight = await dialogHeight(sheet);
      // Drag the top edge down → shorter.
      await dragHandle(page, sheetHandle, { x: 0, y: 100 });
      const shrunkHeight = await dialogHeight(sheet);
      expect(shrunkHeight).toBeLessThan(initialHeight - 60);
      const storedHeight = await page.evaluate(() =>
        window.localStorage.getItem("mms.detailDrawer.height.bottom"),
      );
      expect(storedHeight).not.toBeNull();
      expect(Math.round(Number(storedHeight))).toBe(shrunkHeight);

      // Drag the top edge back up → taller.
      await dragHandle(page, sheetHandle, { x: 0, y: -80 });
      await expect.poll(() => dialogHeight(sheet)).toBeGreaterThan(shrunkHeight + 40);

      // The vaul drag pill still dismisses the sheet (resize did not steal it).
      const pill = sheet.locator('[data-slot="drawer-handle"]');
      await expect(pill).toBeVisible();
      const pillBox = await pill.boundingBox();
      if (!pillBox) throw new Error("vaul handle has no bounding box");
      await page.mouse.move(pillBox.x + pillBox.width / 2, pillBox.y + pillBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(pillBox.x + pillBox.width / 2, pillBox.y + pillBox.height / 2 + 240, {
        steps: 12,
      });
      await page.mouse.up();
      await expect(sheet).toBeHidden({ timeout: 10_000 });
    });

    await test.step("platform console workspace drawer resizes and persists", async () => {
      const browser = page.context().browser();
      expect(browser).not.toBeNull();
      const platformContext = await browser!.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const platformPage = await platformContext.newPage();
      try {
        await platformPage.goto(`${PLATFORM_ORIGIN}/platform/login`, {
          waitUntil: "domcontentloaded",
        });
        await platformPage.locator("#platform-email").waitFor({
          state: "visible",
          timeout: 20_000,
        });
        await platformPage.fill("#platform-email", platformEmail);
        await platformPage.fill("#platform-password", platformPassword);
        await platformPage.click('button[type="submit"]');
        await platformPage.waitForURL("**/platform/dashboard", { timeout: 20_000 });

        await platformPage.goto(`${PLATFORM_ORIGIN}/platform/workspaces`, {
          waitUntil: "domcontentloaded",
        });
        await platformPage.getByRole("searchbox", { name: "Search" }).fill(subdomain);
        const row = platformPage
          .locator("table tbody tr")
          .filter({ hasText: WORKSPACE_NAME })
          .first();
        await expect(row).toBeVisible({ timeout: 25_000 });
        await row.getByText(WORKSPACE_NAME).first().click();

        const platformDialog = platformPage.getByRole("dialog").last();
        await expect(platformDialog).toBeVisible({ timeout: 15_000 });
        const platformHandle = platformDialog.locator('[data-slot="drawer-resize-handle"]');
        await expect(platformHandle).toBeVisible();
        expect(await platformHandle.getAttribute("aria-orientation")).toBe("vertical");

        const initialWidth = await dialogWidth(platformDialog);
        await dragHandle(platformPage, platformHandle, { x: -100, y: 0 });
        const widened = await dialogWidth(platformDialog);
        expect(widened).toBeGreaterThan(initialWidth + 60);
        const stored = await platformPage.evaluate(() =>
          window.localStorage.getItem("mms.detailDrawer.width.md"),
        );
        expect(stored).not.toBeNull();
        expect(Math.round(Number(stored))).toBe(widened);

        await platformPage.keyboard.press("Escape");
        await expect(platformDialog).toBeHidden({ timeout: 10_000 });

        const reopenedRow = platformPage
          .locator("table tbody tr")
          .filter({ hasText: WORKSPACE_NAME })
          .first();
        await reopenedRow.getByText(WORKSPACE_NAME).first().click();
        const reopenedDialog = platformPage.getByRole("dialog").last();
        await expect(reopenedDialog).toBeVisible({ timeout: 15_000 });
        await expect.poll(() => dialogWidth(reopenedDialog)).toBe(widened);
      } finally {
        await platformContext.close();
      }
    });
  });
});
