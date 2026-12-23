import React from "react";
import { Button } from "@mms/ui";

/**
 * Makes a whole widget card one click target. Rendered as a sibling layer rather than a
 * wrapper so the card's headings stay out of the button, and never scaled on press: a
 * shrinking layer would lose the pointer-up near the card's edges and drop the click.
 */
export function WidgetOpenOverlay({
  label,
  onOpen,
}: {
  label: string;
  onOpen: () => void;
}): React.JSX.Element {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onOpen}
      aria-label={label}
      className="absolute inset-0 h-full w-full rounded-2xl hover:bg-transparent active:scale-100 active:bg-transparent focus-visible:ring-inset focus-visible:ring-offset-0"
    />
  );
}
