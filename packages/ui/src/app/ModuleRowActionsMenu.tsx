import React, { type ReactNode } from "react";
import { Edit2, Eye, RotateCcw, Trash2 } from "lucide-react";
import { ROW_ACTIONS_TRIGGER_CLASS, RowActionsMenu, type RowActionItem } from "./RowActionsMenu";

/**
 * Row-action trigger styling shared by Work table/card row action menus.
 *
 * Always visible: hover-only reveal made the Actions column look empty at rest
 * (and on touch there is no hover), so the primary record affordance was
 * undiscoverable. The 44px target and muted border keep it quiet.
 */
export const MODULE_ROW_ACTIONS_TRIGGER_CLASS = ROW_ACTIONS_TRIGGER_CLASS;

export interface ModuleRowActionsMenuProps {
  /** Trigger aria-label (translated by the module). */
  triggerLabel: string;
  /** Common item labels (translated by the module). */
  viewLabel?: string;
  editLabel?: string;
  deleteLabel?: string;
  restoreLabel?: string;
  permanentDeleteLabel?: string;
  /** True when the row is soft-deleted (archive view → restore / permanent delete items). */
  archived: boolean;
  canWrite: boolean;
  canDelete: boolean;
  onView?: () => void;
  onEdit?: () => void;
  onDelete: () => void;
  onRestore?: () => void;
  onPermanentDelete?: () => void;
  /** When true, omit View (face header/footer or card already opens the profile). */
  hideViewItem?: boolean;
  /** Module-specific items rendered between edit and delete/restore (messaging etc.). */
  extras?: ReactNode;
  triggerClassName?: string;
  contentClassName?: string;
  iconClassName?: string;
}

/**
 * Common Work row/card action menu (view / edit / delete / restore) composed on the
 * shared {@link RowActionsMenu}. Modules inject their own item groups as `extras`, so
 * every row-action surface keeps one trigger and one menu chrome.
 */
export const ModuleRowActionsMenu = function ModuleRowActionsMenu({
  triggerLabel,
  viewLabel,
  editLabel,
  deleteLabel,
  restoreLabel,
  permanentDeleteLabel,
  archived,
  canWrite,
  canDelete,
  onView,
  onEdit,
  onDelete,
  onRestore,
  onPermanentDelete,
  hideViewItem = false,
  extras,
  triggerClassName,
  contentClassName,
  iconClassName,
}: ModuleRowActionsMenuProps): React.JSX.Element | null {
  const items: RowActionItem[] = [];

  if (onView && !hideViewItem && viewLabel) {
    items.push({ id: "view", label: viewLabel, icon: Eye, onSelect: onView });
  }

  if (!archived) {
    if (canWrite && onEdit && editLabel) {
      items.push({ id: "edit", label: editLabel, icon: Edit2, onSelect: onEdit });
    }
    if (canDelete && deleteLabel) {
      items.push({
        id: "delete",
        label: deleteLabel,
        icon: Trash2,
        tone: "destructive",
        onSelect: onDelete,
      });
    }
  }

  if (archived && canDelete && onRestore && restoreLabel) {
    items.push({ id: "restore", label: restoreLabel, icon: RotateCcw, onSelect: onRestore });
  }

  if (archived && canDelete && onPermanentDelete && permanentDeleteLabel) {
    items.push({
      id: "permanent-delete",
      label: permanentDeleteLabel,
      icon: Trash2,
      tone: "destructive",
      onSelect: onPermanentDelete,
    });
  }

  return (
    <RowActionsMenu
      triggerLabel={triggerLabel}
      items={items}
      triggerClassName={triggerClassName}
      contentClassName={contentClassName}
      iconClassName={iconClassName}
      busy={false}
    >
      {archived ? null : extras}
    </RowActionsMenu>
  );
};
