import { expect, test } from "@playwright/test";
import { expectFirstOpenDrawer } from "../../helpers/firstOpenDrawer.js";
import { FIRST_OPEN_FIXTURES, seedFirstOpenDrawers } from "../../helpers/firstOpenDrawerSeeds.js";
import { waitForAppShellReady } from "../../helpers/responsive.js";
import { bootstrapAuthenticatedTenantViaApi } from "../../helpers/tenantApiBootstrap.js";
import { seedContacts, seedExamForE2e, seedStudents } from "../../helpers/tenantOperations.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

const temporaryPassword = "Madrasa@1234";
const permanentPassword = "Madrasa@5678";
const platformPassword = "Pa$$w0rd123";

test.describe("First-open drawers — remaining modules", { tag: "@local-only" }, () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("given seeded records, every remaining module opens its first detail drawer when visited directly", async ({
    page,
  }, testInfo) => {
    test.setTimeout(300_000);

    const subdomain = `firstopen${Date.now()}-${testInfo.retry}`;
    const tenantOrigin = `http://${subdomain}.localhost:5173`;
    await bootstrapAuthenticatedTenantViaApi(page, {
      subdomain,
      tenantOrigin,
      adminEmail: `admin@${subdomain}.com`,
      adminPassword: temporaryPassword,
      changedAdminPassword: permanentPassword,
      platformEmail: `platform-${subdomain}@test.com`,
      platformPassword,
    });

    seedContacts(subdomain);
    seedStudents(subdomain);
    await seedFirstOpenDrawers(page);
    seedExamForE2e(subdomain);

    const modules: Array<{
      key: string;
      path: string;
      expectedText: string;
      prepare?: () => Promise<void>;
    }> = [
      { key: "tasks", path: "/tasks", expectedText: FIRST_OPEN_FIXTURES.taskTitle },
      { key: "workshops", path: "/workshops", expectedText: FIRST_OPEN_FIXTURES.workshopTitle },
      {
        key: "questionBank",
        path: "/question-bank",
        expectedText: FIRST_OPEN_FIXTURES.questionText,
      },
      {
        key: "obligations",
        path: "/obligations",
        expectedText: FIRST_OPEN_FIXTURES.obligationReceiptNo,
      },
      {
        key: "hasanat",
        path: "/hasanat-cards",
        expectedText: FIRST_OPEN_FIXTURES.hasanatReason,
        prepare: async () => {
          await page.getByRole("tab", { name: /^Distribute$/i }).click();
        },
      },
      {
        key: "examinations",
        path: "/examinations",
        expectedText: FIRST_OPEN_FIXTURES.examTitle,
      },
    ];

    for (const module of modules) {
      await test.step(`${module.key}: first record drawer`, async () => {
        await page.goto(`${tenantOrigin}${module.path}`, { waitUntil: "domcontentloaded" });
        await waitForAppShellReady(page);
        await expectFirstOpenDrawer(page, {
          expectedText: module.expectedText,
          prepare: module.prepare,
        });
      });
    }

    await test.step("examinations: New Exam form from a direct route", async () => {
      const newExam = page.getByRole("button", { name: /^New Exam$/i }).first();
      await expect(newExam).toBeVisible({ timeout: 15_000 });
      await newExam.click();

      const dialog = page.getByRole("dialog", { name: /Create Exam/i });
      await expect(dialog).toBeVisible({ timeout: 20_000 });
      await expect(dialog.getByRole("combobox", { name: "Subject", exact: true })).toBeVisible({
        timeout: 20_000,
      });
      await expect
        .poll(() =>
          dialog.evaluate(
            (element) =>
              element === document.activeElement || element.contains(document.activeElement),
          ),
        )
        .toBe(true);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden({ timeout: 10_000 });
    });
  });
});
