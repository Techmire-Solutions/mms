import { expect, type Page } from "@playwright/test";
import { assertNoSeriousA11yViolations } from "./a11y.js";

/**
 * Discovers and triggers an overlay (dialog or drawer/FormModal),
 * audits its a11y violations, verifies print styles, active focus trapping,
 * and ensures clean Escape dismissal.
 */
export async function auditOverlay(
  page: Page,
  context: string,
  kind: "dialog" | "drawer",
): Promise<boolean> {
  const mainDialogTrigger = page.locator('#main-content button[aria-haspopup="dialog"]').first();
  const primaryCta = page
    .locator(
      '[data-testid="add-record-cta"], #main-content button:has-text("Add"), #main-content button:has-text("New")',
    )
    .first();
  const rowTrigger = page.locator('table tbody tr button[aria-haspopup="menu"]').first();

  const trigger =
    kind === "dialog"
      ? (await mainDialogTrigger.count()) > 0
        ? mainDialogTrigger
        : page.locator('button[aria-haspopup="dialog"]').first()
      : (await rowTrigger.count()) > 0
        ? rowTrigger
        : primaryCta;

  if ((await trigger.count()) === 0) {
    console.log(`[a11y] ${context}: no ${kind} trigger found — skipped`);
    return false;
  }

  await trigger.click({ timeout: 3_000 }).catch(() => undefined);
  const overlay = page.locator('[role="dialog"]').first();
  let opened = await overlay
    .waitFor({ state: "visible", timeout: kind === "dialog" ? 5_000 : 3_000 })
    .then(() => true)
    .catch(() => false);

  if (!opened && kind === "drawer") {
    // A row-actions menu is the first click; the drawer (or its edit modal) is
    // behind the first menu item. Without this the audit only ever opened a
    // menu and reported "no dialog opened", so drawers went unaudited
    // (2026-10-31 review, UX-04).
    const firstItem = page.locator('[role="menu"] [role="menuitem"]').first();
    if (await firstItem.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await firstItem.click({ timeout: 3_000 }).catch(() => undefined);
      opened = await overlay
        .waitFor({ state: "visible", timeout: 3_000 })
        .then(() => true)
        .catch(() => false);
    }
  }

  if (!opened) {
    console.log(`[a11y] ${context}: ${kind} trigger present but no dialog opened — skipped`);
    return false;
  }

  // Wait for any transient Suspense loading shell (`Loading…` in aria-label or
  // aria-labelledby) to settle into the real overlay before auditing and Escape.
  await page
    .waitForFunction(
      () => {
        const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
        return dialogs.some((el) => {
          const label = el.getAttribute("aria-label");
          if (label && /^loading/i.test(label.trim())) return false;
          const labelledBy = el.getAttribute("aria-labelledby");
          if (labelledBy) {
            const title = document.getElementById(labelledBy);
            if (title && /^loading/i.test(title.textContent?.trim() ?? "")) return false;
          }
          return true;
        });
      },
      { timeout: 5_000 },
    )
    .catch(() => undefined);

  // Verify focus transferred inside the overlay
  const focusInside = await overlay
    .evaluate((el) => el.contains(document.activeElement))
    .catch(() => false);
  expect(focusInside, `${context} (${kind}): active focus must move inside the overlay`).toBe(true);

  await assertNoSeriousA11yViolations(page, { context: `${context} (${kind})` });

  // Suppress overlay scrim under print media
  const backdrop = page.locator("[data-overlay-backdrop]").first();
  if ((await backdrop.count()) > 0) {
    await page.emulateMedia({ media: "print" });
    const printDisplay = await backdrop.evaluate((el) => getComputedStyle(el).display);
    await page.emulateMedia({ media: "screen" });
    expect(
      printDisplay,
      `the overlay scrim still prints under print media (display: ${printDisplay})`,
    ).toBe("none");
  }

  // @axe-core/playwright opens and closes a helper tab; restore frontmost page focus before Escape.
  await page.bringToFront();

  await page
    .evaluate(() => {
      const w = window as Window & {
        __mmsEscapeCount?: number;
        __mmsEscapeProbe?: (e: KeyboardEvent) => void;
      };
      w.__mmsEscapeCount = 0;
      const listener = (e: KeyboardEvent): void => {
        if (e.key === "Escape") {
          w.__mmsEscapeCount = (w.__mmsEscapeCount ?? 0) + 1;
        }
      };
      w.__mmsEscapeProbe = listener;
      window.addEventListener("keydown", listener, true);
    })
    .catch(() => undefined);

  // Dismiss via Escape and assert clean closure
  await page.keyboard.press("Escape");
  const closed = await overlay
    .waitFor({ state: "hidden", timeout: 3_000 })
    .then(() => true)
    .catch(() => false);

  const probeStats = await page
    .evaluate(() => {
      const w = window as Window & {
        __mmsEscapeCount?: number;
        __mmsEscapeProbe?: (e: KeyboardEvent) => void;
      };
      if (w.__mmsEscapeProbe) {
        window.removeEventListener("keydown", w.__mmsEscapeProbe, true);
        delete w.__mmsEscapeProbe;
      }
      const escapeEventsSeen = w.__mmsEscapeCount ?? 0;
      delete w.__mmsEscapeCount;
      const layerRegistry = (globalThis as Record<symbol, unknown>)[
        Symbol.for("@mms/fe-core/overlay-layers")
      ];
      return {
        hasFocus: document.hasFocus(),
        escapeEventsSeen,
        overlayLayerCount: Array.isArray(layerRegistry) ? layerRegistry.length : null,
      };
    })
    .catch(() => null);

  let escapeDiag = "";
  if (!closed) {
    const diag = await page
      .evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        const overlayEl = document.querySelector('[role="dialog"]');
        return {
          activeTag: active?.tagName ?? null,
          activeRole: active?.getAttribute("role") ?? null,
          activeId: active?.id ?? null,
          activeInOverlay: Boolean(overlayEl && active && overlayEl.contains(active)),
          activeInRoot: Boolean(active?.closest("#root")),
          dialogCount: document.querySelectorAll('[role="dialog"]').length,
          overlayRootCount: document.querySelectorAll('[data-slot="overlay-root"]').length,
        };
      })
      .catch(() => null);
    if (diag || probeStats) {
      escapeDiag = ` (${JSON.stringify({ ...diag, ...probeStats })})`;
    }
    // Attempt cleanup dismiss to avoid corrupting subsequent audits
    await page.keyboard.press("Escape").catch(() => undefined);
    const closeBtn = page
      .locator(
        '[role="dialog"] button[aria-label*="close" i], [role="dialog"] button:has-text("Cancel")',
      )
      .first();
    if ((await closeBtn.count()) > 0) {
      await closeBtn.click({ timeout: 1_000 }).catch(() => undefined);
    }
  }

  expect(closed, `${context}: ${kind} overlay failed to close on Escape${escapeDiag}`).toBe(true);
  return true;
}
