import type React from "react";
import { Check } from "lucide-react";
import { Button } from "@mms/ui";

interface PermCellProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

export function PermCell({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}: PermCellProps): React.JSX.Element {
  return (
    <Button
      type="button"
      role="checkbox"
      aria-checked={checked}
      // Colour comes from the variant system, never per-call-site token strings.
      variant={checked ? "primary" : "capsOutline"}
      size="icon"
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      aria-label={ariaLabel}
      className="mx-auto border-2 p-0"
    >
      {checked ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
    </Button>
  );
}
