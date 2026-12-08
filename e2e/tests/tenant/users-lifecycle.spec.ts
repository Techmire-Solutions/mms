import { expect, test, type Page } from "@playwright/test";
import { assertNoSeriousA11yViolations } from "../../helpers/a11y.js";
import { loginTenant } from "../../helpers/moduleTiers.js";
import {
  RESPONSIVE_VIEWPORTS,
  assertNoHorizontalOverflow,
  assertVisibleTablesScrollWrapped,
  forceRtl,
  waitForAppShellReady,
  waitForToastsToClear,
} from "../../helpers/responsive.js";
import { bootstrapAuthenticatedTenantViaApi } from "../../helpers/tenantApiBootstrap.js";
import type { TenantBootstrapCredentials } from "../../helpers/tenantBootstrap.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

async function seedContact(page: Page, origin: string, email: string): Promise<void> {
  await page.goto(`${origin}/site.webmanifest`);
  const res = await page.evaluate(
    async ({ targetEmail }) => {
      const csrf = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/)?.[1];
      const r = await fetch("/api/contacts", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": decodeURIComponent(csrf) } : {}),
        },
        body: JSON.stringify({
          firstName: "Umar",
          lastName: "Farooq",
          gender: "male",
          emails: [{ address: targetEmail, isPrimary: true }],
          phones: [{ number: "+923001112233", isPrimary: true }],
        }),
      });
      return { status: r.status, text: r.ok ? "" : await r.text() };
    },
    { targetEmail: email },
  );
  expect(res.status, `POST /api/contacts failed: ${res.text}`).toBeLessThan(300);
}

test.describe.serial("Users module tenant lifecycle", () => {
  let credentials: TenantBootstrapCredentials;
  const userEmail = `umar.e2e.${Date.now()}@example.com`;

  test.beforeAll(async ({ browser }) => {
    const subdomain = `userslife${Date.now()}${Math.floor(Math.random() * 1000)}`;
    credentials = {
      subdomain,
      tenantOrigin: `http://${subdomain}.localhost:5173`,
      adminEmail: `admin@${subdomain}.com`,
      adminPassword: "Madrasa@1234",
      changedAdminPassword: "Madrasa@5678",
      platformEmail: `platform-${subdomain}@test.com`,
      platformPassword: "Pa$$w0rd123",
    };
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await bootstrapAuthenticatedTenantViaApi(page, credentials);
      await seedContact(page, credentials.tenantOrigin, userEmail);
    } finally {
      await context.close();
    }
  });

  test("creates, edits, resets password, soft-deletes, restores, and inspects Reports/Setup", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await loginTenant(
      page,
      credentials.tenantOrigin,
      credentials.adminEmail,
      credentials.changedAdminPassword,
    );
    await page.goto(`${credentials.tenantOrigin}/users`);
    await waitForAppShellReady(page);

    // 1. Add User via 3-step modal
    await page
      .getByRole("button", { name: /Add user/i })
      .first()
      .click();
    const addDialog = page.getByRole("dialog", { name: /Add New User/i });
    await expect(addDialog).toBeVisible({ timeout: 15_000 });
    await addDialog.locator('input[role="combobox"]').first().fill("Umar Farooq");
    const contactOption = page.getByRole("option", { name: /Umar Farooq/i }).first();
    await expect(contactOption).toBeVisible({ timeout: 15_000 });
    await contactOption.click({ force: true });
    await addDialog.getByRole("button", { name: /Next/i }).click();
    await addDialog
      .getByText(/^Teacher$/i)
      .first()
      .click();
    await addDialog.getByRole("button", { name: /Next/i }).click();

    const createReq = page.waitForResponse(
      (r) =>
        r.url().includes("/api/users") &&
        r.request().method() === "POST" &&
        !r.url().includes("/activity"),
      { timeout: 30_000 },
    );
    await addDialog.getByRole("button", { name: /Create User/i }).click();
    expect((await createReq).ok()).toBe(true);
    const closeBtn = addDialog.getByRole("button", { name: /Close/i }).last();
    if (await closeBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await closeBtn.click();
    }
    await expect(addDialog).toBeHidden({ timeout: 15_000 });
    await waitForToastsToClear(page);

    const userRow = page
      .locator("table:visible tbody tr")
      .filter({ hasText: "Umar Farooq" })
      .first();
    await expect(userRow).toBeVisible({ timeout: 15_000 });

    // 2. Open Detail Drawer, edit role, verify live drawer & table update
    await userRow.click();
    const drawer = page.getByRole("dialog", { name: /Umar Farooq/i });
    await expect(drawer.getByText(userEmail).first()).toBeVisible({ timeout: 10_000 });
    await drawer.getByRole("button", { name: /Edit User/i }).click();

    const editDialog = page.getByRole("dialog", { name: /Edit User/i });
    await expect(editDialog).toBeVisible({ timeout: 10_000 });
    await expect(editDialog.getByText(/When the expiry passes/i)).toBeVisible({ timeout: 5_000 });
    await editDialog
      .getByRole("radio", { name: /^Accountant\b/i })
      .first()
      .click();
    const updateReq = page.waitForResponse(
      (r) =>
        r.url().includes("/api/users/") &&
        (r.request().method() === "PATCH" || r.request().method() === "PUT"),
      { timeout: 30_000 },
    );
    await editDialog.getByRole("button", { name: /Save Changes/i }).click();
    expect((await updateReq).ok()).toBe(true);
    await expect(editDialog).toBeHidden({ timeout: 15_000 });
    await waitForToastsToClear(page);
    await expect(userRow).toContainText(/Accountant/i);
    if (!(await drawer.isVisible().catch(() => false))) {
      await userRow.click();
    }
    await expect(drawer).toContainText(/Accountant/i);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden({ timeout: 10_000 });

    // 3. Reset temporary password from row menu
    await userRow.getByRole("button", { name: /Actions for Umar Farooq/i }).click();
    await page.getByRole("menuitem", { name: /Reset password for Umar Farooq/i }).click();
    const resetDialog = page.getByRole("dialog", { name: /Reset User Password/i });
    await expect(resetDialog).toBeVisible({ timeout: 10_000 });
    const pwInputs = resetDialog.locator("input");
    await pwInputs.nth(0).fill("TempReset@1234");
    await pwInputs.nth(1).fill("TempReset@1234");
    const resetReq = page.waitForResponse(
      (r) => r.url().includes("/reset-password") && r.request().method() === "POST",
      { timeout: 30_000 },
    );
    await resetDialog.getByRole("button", { name: /Reset Password/i }).click();
    expect((await resetReq).ok()).toBe(true);
    await expect(resetDialog).toBeHidden({ timeout: 15_000 });
    await waitForToastsToClear(page);

    // 4. Soft-delete, view Trash, and restore
    await userRow.getByRole("button", { name: /Actions for Umar Farooq/i }).click();
    await page.getByRole("menuitem", { name: /Move Umar Farooq to trash/i }).click();
    const deleteAlert = page.getByRole("alertdialog");
    await expect(deleteAlert).toBeVisible({ timeout: 10_000 });
    await deleteAlert.getByRole("button", { name: /Delete|Confirm|Yes/i }).click();
    await expect(userRow).toBeHidden({ timeout: 15_000 });
    await waitForToastsToClear(page);

    await page.getByRole("button", { name: /Show Deleted/i }).click();
    const trashedRow = page
      .locator("table:visible tbody tr")
      .filter({ hasText: "Umar Farooq" })
      .first();
    await expect(trashedRow).toBeVisible({ timeout: 15_000 });
    await trashedRow.getByRole("button", { name: /Actions for Umar Farooq/i }).click();
    await page.getByRole("menuitem", { name: /Restore/i }).click();
    await page.getByRole("button", { name: /Show Active/i }).click();
    await expect(userRow).toBeVisible({ timeout: 15_000 });

    // 5. Reports & Setup tabs
    const tierNav = page
      .getByRole("tablist", { name: "Section navigation" })
      .or(page.getByRole("navigation", { name: "Section navigation" }))
      .first();
    await tierNav
      .getByRole("tab", { name: /Reports/i })
      .first()
      .click();
    await expect(page.getByText(/Role Distribution|Roles/i).first()).toBeVisible({
      timeout: 10_000,
    });

    await tierNav.getByRole("tab", { name: /Setup/i }).first().click();
    await expect(page.getByRole("tab", { name: /Preferences/i }).first()).toBeVisible({
      timeout: 10_000,
    });
    await page
      .getByRole("tab", { name: /Permissions/i })
      .first()
      .click();
    await expect(page.getByText(/permissions matrix/i).first()).toBeVisible({ timeout: 10_000 });
  });

  test("passes responsive overflow, RTL direction, and axe accessibility checks on /users", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await loginTenant(
      page,
      credentials.tenantOrigin,
      credentials.adminEmail,
      credentials.changedAdminPassword,
    );
    await waitForAppShellReady(page);

    await page.goto(`${credentials.tenantOrigin}/users`);
    await waitForAppShellReady(page);
    for (const vp of RESPONSIVE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoHorizontalOverflow(page);
      await assertVisibleTablesScrollWrapped(page, `/users (${vp.name})`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await assertNoSeriousA11yViolations(page, { context: "/users desktop" });
    await forceRtl(page, "ar");
    await assertNoHorizontalOverflow(page);
  });
});
