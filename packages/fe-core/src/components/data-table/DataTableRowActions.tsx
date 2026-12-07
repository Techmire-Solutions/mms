import type React from "react";
import type { LucideIcon } from "lucide-react";
import { RowActionsMenu } from "@mms/ui/app/RowActionsMenu";

export interface DataTableRowAction {
  id: string;
  /** Accessible name (include the row's name, e.g. "Edit Hadith"). */
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  tone?: "default" | "destructive";
  disabled?: boolean;
  hidden?: boolean;
}

/**
 * Table/card row actions for `DataTable` consumers — a thin adapter over the shared
 * {@link RowActionsMenu}: one 3-dot trigger per row, never an inline icon row.
 *
 * `triggerLabel` must name the row (`common.actionsFor` + record name) so the
 * overflow button is distinguishable out of context.
 */
export function DataTableRowActions({
  actions,
  triggerLabel,
  open,
  triggerVariant = "table",
}: {
  actions: readonly DataTableRowAction[];
  triggerLabel: string;
  /** Optional controlled open state (tests/programmatic menus). */
  open?: boolean;
  /** Trigger chrome context. Default `table`. */
  triggerVariant?: "table" | "card";
}): React.JSX.Element | null {
  return (
    <RowActionsMenu
      open={open}
      triggerLabel={triggerLabel}
      triggerVariant={triggerVariant}
      items={actions.map(
        ({ id, label, icon: Icon, onClick, tone = "default", disabled, hidden }) => ({
          id,
          label,
          icon: Icon,
          onSelect: onClick,
          tone,
          disabled,
          hidden,
        }),
      )}
    />
  );
}
