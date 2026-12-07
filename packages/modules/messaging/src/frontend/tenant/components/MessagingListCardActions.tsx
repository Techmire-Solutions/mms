import type React from "react";
import { Filter, RotateCcw } from "lucide-react";
import { useTranslation } from "@mms/fe-core/i18n";
import type { Message } from "@mms/contracts";
import { RowActionsMenu, type RowActionItem } from "@mms/ui/app/RowActionsMenu";

interface MessagingListCardActionsProps {
  log: Message;
  name: string;
  canWrite: boolean;
  onResendLog: (log: Message) => void;
  onFilterContact?: (name: string) => void;
}

export function MessagingListCardActions({
  log,
  name,
  canWrite,
  onResendLog,
  onFilterContact,
}: MessagingListCardActionsProps): React.JSX.Element {
  const { t } = useTranslation();

  const items: RowActionItem[] = [];

  if (onFilterContact) {
    items.push({
      id: "filter-contact",
      label: t("messaging.filterByContact", { name }),
      icon: Filter,
      onSelect: () => onFilterContact(name),
    });
  }

  if (canWrite) {
    items.push({
      id: "resend",
      label: t("messaging.resend"),
      icon: RotateCcw,
      onSelect: () => onResendLog(log),
    });
  }

  return (
    <RowActionsMenu
      triggerLabel={t("common.actionsFor", { name })}
      triggerVariant="card"
      items={items}
    />
  );
}
