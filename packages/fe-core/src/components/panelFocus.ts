/**
 * First-open focus for MMS dialogs and drawers.
 *
 * Radix's default focuses the first tabbable element inside the panel. In MMS
 * shells that is the header close button or, worse, the first header action
 * (which can be destructive, e.g. Delete on a detail drawer) — so opening a
 * surface armed a destructive control. Focusing the panel itself (`tabIndex=-1`)
 * announces the accessible name via `aria-labelledby` and leaves the user to
 * Tab into the content deliberately.
 *
 * Two opt-outs keep explicit intent: a consumer `onOpenAutoFocus` that calls
 * `preventDefault()`, and an `autoFocus` field that has already taken focus.
 */
export function focusPanelOnOpen(event: Event): void {
  if (event.defaultPrevented) return;
  const panel = event.currentTarget;
  if (!(panel instanceof HTMLElement)) return;

  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== panel && panel.contains(active)) {
    // React's `autoFocus` (or an effect) already placed focus on a field.
    return;
  }
  if (panel.querySelector("[autofocus]")) return;

  event.preventDefault();
  panel.focus({ preventScroll: true });
}

/** Composes a consumer handler with the panel default above. */
export function focusPanelOnOpenWith(
  onOpenAutoFocus?: (event: Event) => void,
): (event: Event) => void {
  return (event) => {
    onOpenAutoFocus?.(event);
    focusPanelOnOpen(event);
  };
}
