/**
 * Client-side half of the critical-CSS-first boot (ADR-026).
 *
 * `createDeferredStylesheetPlugin` emits the compiled stylesheet with
 * `media="print"` so the inline-styled boot island can paint at FCP; this flips it
 * to `all` before the app renders. Kept in its own module so the browser bundle
 * never imports the build plugin (which uses `node:zlib`).
 */

export const DEFERRED_STYLESHEET_SELECTOR = "link[data-mms-styles='deferred']";

/**
 * Applies the deferred stylesheet to the document.
 *
 * Idempotent and safe to call when no deferred link exists (normal builds, cached
 * HTML from an older service worker, tests), and when there is no DOM at all.
 */
export function activateDeferredStylesheet(
  doc: Pick<Document, "querySelectorAll"> | undefined = typeof document === "undefined"
    ? undefined
    : document,
): number {
  if (!doc) return 0;
  let activated = 0;
  for (const link of doc.querySelectorAll(DEFERRED_STYLESHEET_SELECTOR)) {
    const element = link as HTMLLinkElement;
    if (element.media !== "all") {
      element.media = "all";
      activated += 1;
    }
  }
  return activated;
}
