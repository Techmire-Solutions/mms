import { test, expect } from "@playwright/test";
import {
  bootstrapAuthenticatedTenant,
  resetPlatformUsers,
  type TenantBootstrapCredentials,
} from "../../helpers/tenantBootstrap.js";
import {
  addNewFacultyFromClassDialog,
  createContact,
  createSessionOnly,
  openNewClassModal,
  saveNewClassModal,
  seedFacultySetup,
} from "../../helpers/tenantOperations.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

/**
 * Adds a new Faculty record from the Sessions class form and proves the new person lands in
 * the class primary-teacher slot and in the Faculty module's assigned-classes view.
 */
test.describe.serial("Sessions class add-new-faculty E2E", { tag: "@local-only" }, () => {
  const subdomain = `sessions-newfaculty-${Date.now()}`;
  const credentials: TenantBootstrapCredentials = {
    subdomain,
    tenantOrigin: `http://${subdomain}.localhost:5173`,
    adminEmail: `admin@${subdomain}.com`,
    adminPassword: "Madrasa@1234",
    changedAdminPassword: "Madrasa@5678",
    platformEmail: `platform-${subdomain}@test.com`,
    platformPassword: "Pa$$w0rd123",
  };

  test.beforeAll(async () => {
    resetPlatformUsers();
  });

  test("creates a Faculty from the class form and assigns it as primary teacher", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await bootstrapAuthenticatedTenant(page, credentials);

    await page.goto(`${credentials.tenantOrigin}/contacts`);
    await expect(page.locator("h1").first()).toBeVisible();
    await createContact(page, {
      firstName: "Aisha",
      lastName: "Khan",
      gender: "Female",
      phone: "03005550123",
      email: "aisha.khan.e2e@example.com",
    });

    seedFacultySetup(subdomain);

    await page.goto(`${credentials.tenantOrigin}/sessions`);
    await expect(page.locator("h1").first()).toBeVisible();
    await createSessionOnly(page);

    const classDialog = await openNewClassModal(page);
    await classDialog.locator("#class-name").fill("New Faculty Class");
    await addNewFacultyFromClassDialog(page, classDialog, "Aisha Khan");
    await saveNewClassModal(page, classDialog, { name: "New Faculty Class" });

    // The created record is visible in the Faculty module and carries the class role back.
    await page.goto(`${credentials.tenantOrigin}/faculty`);
    await expect(page.locator("h1").first()).toBeVisible();
    const aisha = page.getByRole("button", { name: /Aisha Khan/i }).first();
    await expect(aisha).toBeVisible({ timeout: 20_000 });
    await aisha.click();

    const detail = page.getByRole("dialog", { name: /Faculty details for Aisha Khan/i });
    await expect(detail).toBeVisible({ timeout: 20_000 });
    await expect(detail.getByText("Assigned Classes & Timetable").first()).toBeVisible();
    await expect(detail.getByText("New Faculty Class").first()).toBeVisible({ timeout: 15_000 });
    await expect(detail.getByText(/Primary/).first()).toBeVisible({ timeout: 15_000 });
  });
});
