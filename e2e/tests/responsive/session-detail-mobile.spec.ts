import { expect, test } from "@playwright/test";
import {
  bootstrapAuthenticatedTenantViaApi,
  postJsonFrom,
} from "../../helpers/tenantApiBootstrap.js";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-test-jwt-secret-key-at-least-32-chars-long";

const SESSION_NAME = "Dqrc boys 1448";
/** The pinned header used to take over 250px of a ~540px sheet. */
const MAX_HEADER_PX = 90;

test("session details are readable and scrollable on a phone", async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = Date.now();
  const subdomain = `sdetail${stamp}`;
  const tenantOrigin = `http://${subdomain}.localhost:5173`;
  await bootstrapAuthenticatedTenantViaApi(page, {
    subdomain,
    tenantOrigin,
    adminEmail: `admin@${subdomain}.com`,
    adminPassword: "Madrasa@1234",
    changedAdminPassword: "Madrasa@5678",
    platformEmail: `platform-sdetail-${stamp}@test.com`,
    platformPassword: "Pa$$w0rd123",
  });
  await postJsonFrom(page, tenantOrigin, "/api/sessions", {
    name: SESSION_NAME,
    type: "academic",
    status: "open",
    startDate: "2027-02-09",
    endDate: "2028-01-28",
    baseFee: 0,
    currency: "PKR",
  });

  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`${tenantOrigin}/sessions`);
  await page
    .getByRole("button", { name: new RegExp(SESSION_NAME) })
    .first()
    .click();
  const drawer = page.getByRole("dialog");
  const title = drawer.getByRole("heading", { name: SESSION_NAME });
  const tablist = drawer.getByRole("tablist");
  await expect(title).toBeInViewport({ ratio: 1 });

  // The title shares its row with icon buttons only, so it stays on one line.
  expect((await title.boundingBox())?.height ?? 0).toBeLessThan(30);
  await expect(drawer.getByRole("button", { name: "Message" })).toBeInViewport({ ratio: 1 });

  // Only the title row stays pinned: scrolling brings the tabs right under it.
  const scroller = drawer.locator(".scroll-state-container");
  const pinnedHeight = await scroller.evaluate(
    (element) =>
      element.getBoundingClientRect().top -
      (element.closest('[role="dialog"]')?.getBoundingClientRect().top ?? 0),
  );
  expect(pinnedHeight).toBeLessThan(MAX_HEADER_PX);
  await scroller.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect
    .poll(async () => {
      const [tabs, body] = [await tablist.boundingBox(), await scroller.boundingBox()];
      return Math.abs((tabs?.y ?? 0) - (body?.y ?? 0));
    })
    .toBeLessThan(8);
  await expect(
    drawer.getByRole("tabpanel").getByRole("button", { name: "Class" }).last(),
  ).toBeInViewport({ ratio: 1 });

  // An arrow marks the hidden tabs and brings the last one into view.
  const cue = drawer.locator('[data-slot="tab-scroll-cue"][data-edge="end"]');
  await expect(cue).toBeVisible();
  await expect(async () => {
    if (await cue.isVisible()) await cue.click();
    await expect(cue).toBeHidden({ timeout: 500 });
  }).toPass();
  await expect(tablist.getByRole("tab").last()).toBeInViewport({ ratio: 0.95 });
});
