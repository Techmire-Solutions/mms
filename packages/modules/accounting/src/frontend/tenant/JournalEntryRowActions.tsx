import type { JSX } from "react";
import { CheckCircle2, Printer, RotateCcw } from "lucide-react";
import { DropdownMenuItem } from "@mms/ui";
import { ModuleRowActionsMenu } from "@mms/ui/app/ModuleRowActionsMenu";
import { useTranslation } from "@mms/fe-core/i18n";
import type { JournalEntry } from "./accountingData";

interface JournalEntryRowActionsProps {
  entry: JournalEntry;
  canWrite: boolean;
  canDelete: boolean;
  showDeleted: boolean;
  /** When true, omit View (card already exposes a View control). */
  hideViewItem?: boolean;
  onView: (entry: JournalEntry) => void;
  onEdit: (entry: JournalEntry) => void;
  onCopy?: (entry: JournalEntry) => void;
  onPost: (entry: JournalEntry) => void;
  onReverse: (entry: JournalEntry) => void;
  onTrashAction: (id: string) => void;
  /** Present for posted vouchers that can be printed. */
  onPrintVoucher?: (entry: JournalEntry) => void;
  triggerClassName?: string;
}

/**
 * Accounting journal entry row/card actions — thin adapter over the shared
 * {@link ModuleRowActionsMenu}; Post / Reverse are injected as module extras,
 * and Archive / Restore route to the parent's trash action (confirm dialog
 * owned by the list, not native confirm()).
 */
export function JournalEntryRowActions({
  entry,
  canWrite,
  canDelete,
  showDeleted,
  hideViewItem = false,
  onView,
  onEdit,
  onCopy,
  onPost,
  onReverse,
  onTrashAction,
  onPrintVoucher,
  triggerClassName,
}: JournalEntryRowActionsProps): JSX.Element {
  const { t } = useTranslation();
  const isDraft = entry.status === "draft";
  const isPosted = entry.status === "posted";
  // A reversed voucher keeps `status: "posted"`; the list projects the active
  // reversal so the action disappears instead of failing with a 409 after click.
  const isReversed = Boolean(entry.active_reversal_entry_id);

  return (
    <ModuleRowActionsMenu
      triggerLabel={t("common.actionsFor", { name: entry.ref })}
      viewLabel={t("accounting.table.view")}
      editLabel={t("accounting.table.edit")}
      copyLabel={t("common.copy")}
      deleteLabel={t("common.delete")}
      restoreLabel={t("accounting.trash.restore")}
      archived={showDeleted}
      canWrite={canWrite && isDraft}
      canCopy={canWrite}
      canDelete={canDelete && (isDraft || showDeleted)}
      onView={() => onView(entry)}
      onEdit={() => onEdit(entry)}
      onCopy={onCopy ? () => onCopy(entry) : undefined}
      onDelete={() => onTrashAction(entry.id)}
      onRestore={showDeleted ? () => onTrashAction(entry.id) : undefined}
      hideViewItem={hideViewItem}
      triggerClassName={triggerClassName}
      extras={
        !showDeleted && ((canWrite && (isDraft || isPosted)) || onPrintVoucher) ? (
          <>
            {onPrintVoucher ? (
              <DropdownMenuItem onClick={() => onPrintVoucher(entry)}>
                <Printer className="w-3.5 h-3.5 me-2" /> {t("accounting.journal.voucher.print")}
              </DropdownMenuItem>
            ) : null}
            {canWrite && isDraft ? (
              <DropdownMenuItem onClick={() => onPost(entry)}>
                <CheckCircle2 className="w-3.5 h-3.5 me-2 text-success" />{" "}
                {t("accounting.journal.actions.post")}
              </DropdownMenuItem>
            ) : null}
            {canWrite && isPosted && !isReversed ? (
              <DropdownMenuItem onClick={() => onReverse(entry)}>
                <RotateCcw className="w-3.5 h-3.5 me-2 text-warning" />{" "}
                {t("accounting.journal.actions.reverse")}
              </DropdownMenuItem>
            ) : null}
          </>
        ) : undefined
      }
    />
  );
}
