import { test, expect } from "@playwright/test";
import {
  bootstrapAuthenticatedTenant,
  resetPlatformUsers,
  type TenantBootstrapCredentials,
} from "../../helpers/tenantBootstrap.js";
import { assertNoSeriousA11yViolations } from "../../helpers/a11y.js";
import { assertNoHorizontalOverflow, forceRtl } from "../../helpers/responsive.js";
import {
  assignSessionFaculty,
  closeMessageComposer,
  closeSessionDrawer,
  createFacultyFromContact,
  createSessionOnly,
  seedSessionEnrollmentViaApi,
  createTestContactJaneDoe,
  createTestContactJohnDoe,
  openNewClassModal,
  openSessionAudienceComposer,
  openSessionDetail,
  openSessionMessageMenu,
  registerStudentJaneDoe,
  saveNewClassModal,
  waitForToastOverlayToClear,
} from "../../helpers/tenantOperations.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

/**
 * Session bulk messaging + class-creation defaults.
 *
 * Proves through the UI (not the unit seams):
 * - the first class opens on the standard blank form;
 * - a second class is pre-filled from the most recently created one and stays editable;
 * - the session Message menu resolves each audience (faculty / enrolled students / assigned
 *   teachers) through `GET /api/sessions/:id/message-recipients` and opens the standard composer;
 * - the menu and composer are axe-clean, and the drawer/menu/class modal stay inside the viewport
 *   at 375 / 768 / 1440 in LTR and RTL.
 *
 * Nothing is sent: every composer is closed before dispatch.
 */
test.describe.serial("Sessions messaging + class defaults E2E", { tag: "@local-only" }, () => {
  const subdomain = `sessions-msgdefaults-${Date.now()}`;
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

  test("pre-fills subsequent classes and messages each session audience", async ({ page }) => {
    test.setTimeout(300_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await bootstrapAuthenticatedTenant(page, credentials);

    await page.goto(`${credentials.tenantOrigin}/contacts`);
    await expect(page.locator("h1").first()).toBeVisible();
    await createTestContactJaneDoe(page);
    await createTestContactJohnDoe(page);

    await page.goto(`${credentials.tenantOrigin}/students`);
    await expect(page.locator("h1").first()).toBeVisible();
    await registerStudentJaneDoe(page);

    await page.goto(`${credentials.tenantOrigin}/faculty`);
    await expect(page.locator("h1").first()).toBeVisible();
    await createFacultyFromContact(page);

    await page.goto(`${credentials.tenantOrigin}/sessions`);
    await expect(page.locator("h1").first()).toBeVisible();
    await page
      .getByRole("button", { name: /new session/i })
      .first()
      .click();
    const sessionAuditDialog = page.getByRole("dialog", { name: /new session/i });
    await expect(sessionAuditDialog).toBeVisible();
    await assertNoSeriousA11yViolations(page, {
      context: "session form modal @1440 (LTR)",
    });
    await sessionAuditDialog.getByRole("button", { name: "Cancel" }).first().click();
    await expect(sessionAuditDialog).toBeHidden({ timeout: 20_000 });
    await createSessionOnly(page);

    // ----- First class: standard blank form -----
    const firstClass = await openNewClassModal(page);
    await expect(firstClass.locator("#class-name")).toHaveValue("");
    await firstClass.locator("#class-admission-rules-section > summary").click();
    await expect(firstClass.locator("#class-min-age")).toHaveValue("");
    await expect(firstClass.locator("#class-capacity")).toHaveValue("");
    await assertNoSeriousA11yViolations(page, {
      context: "class form modal basics @1440 (LTR)",
    });
    await saveNewClassModal(page, firstClass, {
      name: "Tajweed A",
      facultyName: "John Doe",
      capacity: "25",
      maxAge: "25",
    });
    await waitForToastOverlayToClear(page, "after the first class");

    // ----- Second class: pre-filled from the most recently created class, editable -----
    const secondClass = await openNewClassModal(page);
    await expect(secondClass.getByText(/Pre-filled from Tajweed A/i)).toBeVisible();
    await expect(secondClass.locator("#class-name")).toHaveValue("Tajweed A 2");
    const closedAdmissionRules = secondClass.locator("#class-admission-rules-section:not([open])");
    if ((await closedAdmissionRules.count()) > 0) {
      await closedAdmissionRules.locator("> summary").click();
    }
    await expect(secondClass.locator("#class-capacity")).toHaveValue("25");
    await expect(secondClass.locator("#class-max-age")).toHaveValue("25");
    await expect(secondClass.locator("#class-min-age")).toHaveValue("");
    await secondClass.getByRole("tab", { name: /Teachers/i }).click();
    await expect(secondClass.locator("#class-quick-teacher")).toBeVisible();
    await expect(secondClass.locator("#class-quick-teacher option:checked")).toContainText(
      "John Doe",
    );
    await assertNoSeriousA11yViolations(page, {
      context: "class form modal teachers @1440 (LTR)",
    });
    await saveNewClassModal(page, secondClass, { name: "Tajweed B" });
    await expect(page.getByText("Tajweed A", { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText("Tajweed B", { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    });

    // ----- Faculty audience -----
    await assignSessionFaculty(page, "John Doe");
    await openSessionMessageMenu(page);
    await assertNoSeriousA11yViolations(page, {
      context: "sessions message menu @1440 (LTR)",
    });
    const facultyMessage = await openSessionAudienceComposer(page, "faculty", "John Doe", {
      menuOpen: true,
    });
    expect(facultyMessage.names).toContain("John Doe");
    await assertNoSeriousA11yViolations(page, {
      context: "sessions message composer @1440 (LTR)",
    });
    await closeMessageComposer(page);

    // ----- Students audience (Jane enrolled in the same session) -----
    await seedSessionEnrollmentViaApi(page, {
      studentName: "Jane Doe",
      sessionName: "Afternoon Tajweed 2026",
      className: "Tajweed A",
    });
    await page.goto(`${credentials.tenantOrigin}/sessions`);
    await openSessionDetail(page);
    const studentMessage = await openSessionAudienceComposer(page, "students", "Jane Doe");
    expect(studentMessage.names).toContain("Jane Doe");
    await closeMessageComposer(page);

    // ----- Teachers audience (the class teacher is the assigned teacher) -----
    const teacherMessage = await openSessionAudienceComposer(page, "teachers", "John Doe");
    expect(teacherMessage.names).toContain("John Doe");
    await closeMessageComposer(page);

    // ----- Responsive: drawer + menu + class pre-fill inside the viewport -----
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      // Crossing the mobile/desktop breakpoint remounts the drawer, and a leftover drawer from the
      // previous width can disappear right after it looks visible. Let the breakpoint settle, close
      // any drawer, then open the session fresh from the directory at this width.
      await page.waitForTimeout(500);
      await closeSessionDrawer(page);
      await openSessionDetail(page);
      await openSessionMessageMenu(page);
      await assertNoHorizontalOverflow(page);
      await page.keyboard.press("Escape");

      const classDialog = await openNewClassModal(page);
      // The latest class is "Tajweed B", so the next suggestion is numbered after it.
      await expect(classDialog.locator("#class-name")).toHaveValue("Tajweed B 2");
      await assertNoHorizontalOverflow(page);
      await classDialog.getByRole("button", { name: "Cancel" }).first().click();
      const discard = page.getByRole("alertdialog", { name: /Unsaved Changes/i });
      if (await discard.isVisible({ timeout: 1_000 }).catch(() => false)) {
        await discard.getByRole("button", { name: "Yes" }).click();
      }
      await expect(classDialog).toBeHidden({ timeout: 20_000 });
    }

    // ----- RTL: the menu opens toward the inline end and stays inside the viewport -----
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(500);
    await closeSessionDrawer(page);
    await openSessionDetail(page);
    await forceRtl(page, "ar");
    await openSessionMessageMenu(page);
    await assertNoHorizontalOverflow(page);
    const menu = page.getByRole("menu").or(page.locator('[role="menu"]')).first();
    const menuBox = await menu.boundingBox();
    expect(menuBox).not.toBeNull();
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    if (menuBox && viewport) {
      expect(menuBox.x).toBeGreaterThanOrEqual(0);
      expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(viewport.width + 1);
    }
    await page.keyboard.press("Escape");
    await closeSessionDrawer(page);

    expect(pageErrors).toEqual([]);
  });
});
