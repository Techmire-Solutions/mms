import { expect, type Locator, type Page } from "@playwright/test";

export interface FirstOpenDrawerOptions {
  /** Text of the record row to open; defaults to the first visible row. */
  rowText?: string | RegExp;
  /** Text that must be visible inside the opened detail drawer. */
  expectedText: string | RegExp;
  /** Optional navigation within the page (for example selecting a tab) before looking for rows. */
  prepare?: () => Promise<void>;
}

/**
 * Opens the detail drawer for a record row the way an operator would and asserts the
 * first-open contract: the drawer is visible, named, focused inside, shows the seeded
 * record content, and closes cleanly with Escape.
 *
 * The table row itself is the detail trigger in several modules. Where a row-action
 * menu or a direct View button exists it is preferred, so the test follows a real
 * operator path rather than relying on internal markup.
 */
export async function openFirstDrawer(
  page: Page,
  options: FirstOpenDrawerOptions,
): Promise<Locator> {
  if (options.prepare) await options.prepare();

  const rows = page.locator("table:visible tbody tr");
  const row = options.rowText ? rows.filter({ hasText: options.rowText }).first() : rows.first();

  await expect(row, "a record row must be visible before opening its drawer").toBeVisible({
    timeout: 25_000,
  });

  const directView = row.getByRole("button", { name: /^View\b/i }).first();
  const hasDirectView = await directView
    .waitFor({ state: "visible", timeout: 800 })
    .then(() => true)
    .catch(() => false);

  if (hasDirectView) {
    await directView.click();
  } else {
    const rowMenu = row.locator('button[aria-haspopup="menu"]').first();
    const hasRowMenu = await rowMenu
      .waitFor({ state: "visible", timeout: 800 })
      .then(() => true)
      .catch(() => false);

    if (hasRowMenu) {
      await rowMenu.click();
      const viewItem = page.getByRole("menuitem", { name: /^View\b/i }).first();
      const menuHasView = await viewItem
        .waitFor({ state: "visible", timeout: 2_000 })
        .then(() => true)
        .catch(() => false);

      if (menuHasView) {
        await viewItem.click();
      } else {
        await page.keyboard.press("Escape");
        await row.click();
      }
    } else {
      await row.click();
    }
  }

  const dialog = page.getByRole("dialog").last();
  await expect(dialog, "the first record must open its detail drawer").toBeVisible({
    timeout: 20_000,
  });
  await expect(dialog).toHaveAccessibleName(/.+/);
  await expect(
    dialog.getByText(options.expectedText).filter({ visible: true }).first(),
    "the drawer must show the seeded record content",
  ).toBeVisible({ timeout: 20_000 });

  await expect
    .poll(
      () =>
        dialog.evaluate(
          (element) =>
            element === document.activeElement || element.contains(document.activeElement),
        ),
      { message: "first-open focus must move inside the drawer", timeout: 10_000 },
    )
    .toBe(true);

  return dialog;
}

export async function expectFirstOpenDrawer(
  page: Page,
  options: FirstOpenDrawerOptions,
): Promise<void> {
  const dialog = await openFirstDrawer(page, options);
  await page.keyboard.press("Escape");
  await expect(dialog, "Escape must close the detail drawer").toBeHidden({ timeout: 10_000 });
}
