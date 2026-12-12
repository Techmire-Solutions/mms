import type { JSX } from "react";
import { Printer, Receipt } from "lucide-react";
import { DropdownMenuItem } from "@mms/ui";
import { EntityMessagingActions } from "@mms/fe-core/components/EntityMessagingActions";
import { ModuleRowActionsMenu } from "@mms/ui/app/ModuleRowActionsMenu";
import { useTranslation } from "@mms/fe-core/i18n";
import type { ObligationCollection } from "../lib/obligationsData";

interface ObligationCollectionRowActionsProps {
  collection: ObligationCollection;
  canWrite: boolean;
  canDelete: boolean;
  showDeleted: boolean;
  /** When true, omit View (card already exposes a View control). */
  hideViewItem?: boolean;
  onView: (collection: ObligationCollection) => void;
  onCopy?: (collection: ObligationCollection) => void;
  onPrint: (collection: ObligationCollection) => void;
  onMessage?: (channel: "sms" | "whatsapp" | "email", collections: ObligationCollection[]) => void;
  onViewVoucher?: (collection: ObligationCollection) => void;
  onTrashAction: (id: string) => void;
  triggerClassName?: string;
}

/**
 * Obligations collection row/card actions — thin adapter over the shared
 * {@link ModuleRowActionsMenu}; Print + WhatsApp/SMS are injected as module
 * extras, and Archive / Restore route to the parent's trash action (confirm
 * dialog owned by the list, not native confirm()).
 */
export function ObligationCollectionRowActions({
  collection,
  canWrite,
  canDelete,
  showDeleted,
  hideViewItem = false,
  onView,
  onCopy,
  onPrint,
  onMessage,
  onViewVoucher,
  onTrashAction,
  triggerClassName,
}: ObligationCollectionRowActionsProps): JSX.Element {
  const { t } = useTranslation();
  const showMessaging = Boolean(onMessage) && !showDeleted;
  const showPrint = !showDeleted;
  const showVoucher = Boolean(onViewVoucher) && !showDeleted;

  return (
    <ModuleRowActionsMenu
      triggerLabel={t("common.actionsFor", { name: collection.receipt_no })}
      viewLabel={t("obligations.actions.viewShort")}
      copyLabel={t("common.copy")}
      deleteLabel={t("common.delete")}
      restoreLabel={t("obligations.trash.restore")}
      archived={showDeleted}
      canWrite={canWrite}
      canDelete={canDelete}
      onView={() => onView(collection)}
      onEdit={undefined}
      onCopy={onCopy ? () => onCopy(collection) : undefined}
      onDelete={() => onTrashAction(collection.id)}
      onRestore={showDeleted ? () => onTrashAction(collection.id) : undefined}
      hideViewItem={hideViewItem}
      triggerClassName={triggerClassName}
      extras={
        showPrint || showMessaging || showVoucher ? (
          <>
            {showVoucher && onViewVoucher ? (
              <DropdownMenuItem onClick={() => onViewVoucher(collection)}>
                <Receipt className="w-3.5 h-3.5 me-2" /> {t("obligations.actions.viewVoucher")}
              </DropdownMenuItem>
            ) : null}
            {showPrint ? (
              <DropdownMenuItem onClick={() => onPrint(collection)}>
                <Printer className="w-3.5 h-3.5 me-2" /> {t("obligations.actions.printShort")}
              </DropdownMenuItem>
            ) : null}
            {showMessaging && onMessage ? (
              <EntityMessagingActions
                variant="dropdown"
                showWhatsApp
                showSms
                showEmail={false}
                onWhatsApp={() => onMessage("whatsapp", [collection])}
                onSms={() => onMessage("sms", [collection])}
                onEmail={() => undefined}
                labels={{
                  whatsapp: t("obligations.list.actionWhatsApp"),
                  sms: t("obligations.list.actionSms"),
                  email: t("messaging.channel.email"),
                }}
              />
            ) : null}
          </>
        ) : undefined
      }
    />
  );
}
