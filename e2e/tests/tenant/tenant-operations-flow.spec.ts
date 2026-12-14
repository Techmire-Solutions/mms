import { test, expect } from "@playwright/test";
import { assertModuleTierSmoke } from "../../helpers/moduleTiers.js";
import { expectFirstOpenDrawer } from "../../helpers/firstOpenDrawer.js";
import {
  bootstrapAuthenticatedTenant,
  resetPlatformUsers,
  type TenantBootstrapCredentials,
} from "../../helpers/tenantBootstrap.js";
import {
  createAccountsAndJournalEntry,
  createFinanceInvoice,
  createMessagingTemplateAndCampaign,
  createSessionAndClass,
  createStudentEnrollment,
  createFacultyFromContact,
  createTestContactJaneDoe,
  createTestContactJohnDoe,
  createUserFromContact,
  recordInvoicePayment,
  registerStudentJaneDoe,
  waitForToastOverlayToClear,
} from "../../helpers/tenantOperations.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

test.describe.serial("Tenant Operations & Module Flows E2E", { tag: "@local-only" }, () => {
  test.beforeAll(async () => {
    resetPlatformUsers();
  });

  test("should execute full operational module flows: faculty, finance, sessions, enrollments, messaging, accounting, and users", async ({
    page,
  }, testInfo) => {
    test.setTimeout(270_000);

    const subdomain = `ops${Date.now()}-${testInfo.retry}`;
    const credentials: TenantBootstrapCredentials = {
      subdomain,
      tenantOrigin: `http://${subdomain}.localhost:5173`,
      adminEmail: `admin@${subdomain}.com`,
      adminPassword: "Madrasa@1234",
      changedAdminPassword: "Madrasa@5678",
      platformEmail: `platform-${subdomain}@test.com`,
      platformPassword: "Pa$$w0rd123",
    };

    const navigateTo = async (path: string) => {
      await page.goto(`${credentials.tenantOrigin}${path}`);
      await page.waitForLoadState("domcontentloaded");
      await expect(page.locator("h1").first()).toBeVisible({ timeout: 30_000 });
    };

    // Bootstrap tenant workspace and login
    await bootstrapAuthenticatedTenant(page, credentials);
    await expect(page.locator("h1")).toContainText("Assalamu Alaikum");

    // 1. Verify module shells accessibility
    for (const modulePath of [
      "/faculty",
      "/finance",
      "/sessions",
      "/messaging",
      "/users",
      "/accounting",
      "/tasks",
    ] as const) {
      await assertModuleTierSmoke(page, modulePath, credentials.tenantOrigin);
    }

    // 2. Soft-delete trash toggle check on Students
    await navigateTo("/students");
    const trashToggle = page.getByRole("button", { name: /Show deleted|Show active/i }).first();
    await expect(trashToggle).toBeVisible({ timeout: 20_000 });
    await trashToggle.click();
    const showActiveBtn = page.getByRole("button", { name: /Show active/i }).first();
    await expect(showActiveBtn).toBeVisible();
    await showActiveBtn.click();

    // 3. Settings shell check
    await page.goto(`${credentials.tenantOrigin}/settings`);
    await page.waitForLoadState("domcontentloaded");
    await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible({
      timeout: 30_000,
    });

    // 4. Create base contacts (Jane Doe & John Doe) and Student
    await navigateTo("/contacts");
    await createTestContactJaneDoe(page);
    await createTestContactJohnDoe(page);

    await navigateTo("/students");
    await registerStudentJaneDoe(page);

    // 5. Create Faculty from John Doe contact
    await navigateTo("/faculty");
    await createFacultyFromContact(page);

    // 6. Create Finance Invoice for Jane Doe
    await navigateTo("/finance");
    await createFinanceInvoice(page);

    // 7. Create Session & Class
    await navigateTo("/sessions");
    await createSessionAndClass(page);

    // 8. Enroll Jane Doe in Afternoon Tajweed 2026
    await navigateTo("/enrollments");
    await createStudentEnrollment(page);
    await waitForToastOverlayToClear(page, "before enrollment drawer");
    await expectFirstOpenDrawer(page, {
      rowText: "Jane Doe",
      expectedText: "Afternoon Tajweed 2026",
    });

    // 9. Record Invoice Payment
    await navigateTo("/finance");
    await recordInvoicePayment(page);

    // 10. Create Messaging Template & dispatch SMS campaign
    await waitForToastOverlayToClear(page, "before messaging navigation");
    await navigateTo("/messaging");
    await createMessagingTemplateAndCampaign(page);
    await waitForToastOverlayToClear(page, "before messaging drawer");
    await expectFirstOpenDrawer(page, {
      rowText: "Jane Doe",
      expectedText: /fee balance is due/i,
    });

    // 11. Create Chart of Accounts & balanced Journal Entry
    await navigateTo("/accounting");
    await createAccountsAndJournalEntry(page);
    await waitForToastOverlayToClear(page, "before accounting drawer");
    await expectFirstOpenDrawer(page, {
      rowText: /E2E fee collection journal/i,
      expectedText: /E2E fee collection journal/i,
    });

    // 12. Create User account for John Doe
    await navigateTo("/users");
    await createUserFromContact(page);
  });
});
