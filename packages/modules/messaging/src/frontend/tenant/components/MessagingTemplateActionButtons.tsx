import React from "react";
import { Copy, Edit3, Files, Trash2 } from "lucide-react";
import type { MessageTemplate } from "@mms/contracts";
import { RowActionsMenu, type RowActionItem } from "@mms/ui/app/RowActionsMenu";
import { useTranslation } from "@mms/fe-core/i18n";

export interface MessagingTemplateActionButtonsProps {
  template: MessageTemplate;
  canWrite: boolean;
  onCopy: (body: string) => void;
  onDuplicate: (template: MessageTemplate) => void;
  onEdit: (template: MessageTemplate) => void;
  onDeleteRequest: (id: string) => void;
  variant?: "table" | "card";
  /** Optional controlled open state (tests/programmatic menus). */
  open?: boolean;
}

/**
 * Messaging template row/card actions — the shared 3-dot menu. Copy is always
 * available; duplicate/edit/delete follow write permission and template ownership.
 * The read-only "SYSTEM" badge renders in the template header instead.
 */
export function MessagingTemplateActionButtons({
  template,
  canWrite,
  onCopy,
  onDuplicate,
  onEdit,
  onDeleteRequest,
  variant = "table",
  open,
}: MessagingTemplateActionButtonsProps): React.JSX.Element | null {
  const { t } = useTranslation();
  // System presets are read-only: only custom templates get edit/delete. The
  // "SYSTEM" tag follows the template, not the viewer's write permission.
  const isCustom = template.id.startsWith("custom_");

  const items: RowActionItem[] = [
    {
      id: "copy",
      label: t("messaging.copyTemplate"),
      icon: Copy,
      onSelect: () => onCopy(template.body),
    },
  ];

  if (canWrite) {
    items.push({
      id: "duplicate",
      label: t("messaging.duplicateTemplate"),
      icon: Files,
      onSelect: () => onDuplicate(template),
    });
  }

  if (canWrite && isCustom) {
    items.push(
      {
        id: "edit",
        label: t("common.edit"),
        icon: Edit3,
        onSelect: () => onEdit(template),
      },
      {
        id: "delete",
        label: t("common.delete"),
        icon: Trash2,
        tone: "destructive",
        onSelect: () => onDeleteRequest(template.id),
      },
    );
  }

  return (
    <RowActionsMenu
      open={open}
      triggerLabel={t("common.actionsFor", { name: template.label })}
      triggerVariant={variant}
      items={items}
    />
  );
}
