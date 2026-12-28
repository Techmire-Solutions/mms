import { expect, test } from "@playwright/test";
import { bootstrapAuthenticatedTenantViaApi } from "../../helpers/tenantApiBootstrap.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

/** Smallest height that shows a label and its control. */
const MIN_FIELD_AREA_PX = 150;

test("add contact form is usable on a phone", async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = Date.now();
  const subdomain = `cform${stamp}`;
  const tenantOrigin = `http://${subdomain}.localhost:5173`;
  await bootstrapAuthenticatedTenantViaApi(page, {
    subdomain,
    tenantOrigin,
    adminEmail: `admin@${subdomain}.com`,
    adminPassword: "Madrasa@1234",
    changedAdminPassword: "Madrasa@5678",
    platformEmail: `platform-cform-${stamp}@test.com`,
    platformPassword: "Pa$$w0rd123",
  });

  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`${tenantOrigin}/contacts`);
  await page
    .getByRole("button", { name: /add contact/i })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  const firstName = dialog.getByRole("textbox", { name: /first name/i });

  // The tab grid used to take the whole body, leaving the fields 0px tall.
  await expect(firstName).toBeInViewport();
  const panel = await dialog.getByRole("tabpanel").boundingBox();
  expect(panel?.height ?? 0).toBeGreaterThan(MIN_FIELD_AREA_PX);

  // Saving an incomplete form names the missing field and moves to it, from any tab.
  const lastTab = dialog.getByRole("tab").last();
  await lastTab.click();
  await expect(lastTab).toBeInViewport({ ratio: 1 });
  await dialog.getByRole("button", { name: /save contact/i }).click();
  await expect(firstName).toBeFocused();
  await expect(firstName).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByRole("alert").first()).toContainText(/first name is required/i);

  await firstName.fill("Zayd");
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
});
