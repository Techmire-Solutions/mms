import React from "react";
import { Eye, RotateCcw } from "lucide-react";
import type { Message } from "@mms/contracts";
import type { StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import { WorkBatchTable } from "@mms/fe-core/components/WorkBatchTable";
import { RowActionsMenu } from "@mms/ui/app/RowActionsMenu";
import { useTranslation } from "@mms/fe-core/i18n";
import { formatDirectoryPageCountLabel } from "@mms/fe-core/tenant/formatDirectoryPageCountLabel";
import { SEMANTIC_BG } from "@mms/fe-core/ui/semanticTone";
import { MESSAGING_KB_FOCUS_CLASS } from "../hooks/useMessagingWorkTierKeyboardNav";
import type { MessagingSelectedLogsMap } from "./MessagingWorkTier";
import { useMessagingTableColumns } from "./useMessagingTableColumns";

export interface MessagingListDesktopTableProps {
  logs: Message[];
  selectedIds: MessagingSelectedLogsMap;
  allVisibleSelected: boolean;
  someVisibleSelected: boolean;
  canWrite: boolean;
  logStatusConfig: Record<string, StatusBadgeConfigItem>;
  getRecipientName: (contactId: string | number) => string;
  getColumnWidth: (key: string) => number | undefined;
  isColumnVisible: (key: string) => boolean;
  setColumnWidth: (key: string, width: number) => void;
  /** id of the log targeted by j/k keyboard navigation (for visible focus styling). */
  focusedLogId?: string | null;
  onToggleLog: (log: Message, shiftKey?: boolean) => void;
  onToggleAllVisible: (checked: boolean) => void;
  onResendLog: (log: Message) => void;
  onViewLog?: (log: Message) => void;
  onFilterContact?: (name: string) => void;
  /** Shared footer label from the work-tier controller (cards use the same one). */
  pageCountLabel?: string;
}

export function MessagingListDesktopTable({
  logs,
  selectedIds,
  allVisibleSelected,
  someVisibleSelected,
  canWrite,
  logStatusConfig,
  getRecipientName,
  getColumnWidth,
  isColumnVisible,
  onToggleLog,
  onToggleAllVisible,
  onResendLog,
  onViewLog,
  onFilterContact,
  focusedLogId,
  setColumnWidth,
  pageCountLabel: pageCountLabelProp,
}: MessagingListDesktopTableProps): React.JSX.Element {
  const { t } = useTranslation();

  const columns = useMessagingTableColumns({
    isColumnVisible,
    logStatusConfig,
    getRecipientName,
    onFilterContact,
  });

  const selectedCount = Object.keys(selectedIds).length;
  const pageCountLabel =
    pageCountLabelProp ??
    formatDirectoryPageCountLabel(logs.length, t, {
      singular: "messaging.log",
      plural: "messaging.logs",
    });

  return (
    <WorkBatchTable<Message>
      data={logs}
      columns={columns}
      caption={t("messaging.logs")}
      className="table-fixed text-xs"
      stickyColumnId="recipient"
      onRowClick={onViewLog}
      rowClassName={(log) => {
        const classes = [
          log.id === focusedLogId
            ? `ring-2 ring-primary/60 ring-inset ${MESSAGING_KB_FOCUS_CLASS}`
            : "",
          // Archived rows look different from active ones: the toggle alone is
          // easy to miss once the list scrolls.
          log.deletedAt ? "opacity-70" : "",
          log.status === "failed"
            ? `${SEMANTIC_BG.destructive} hover:bg-destructive/10 border-s-2 border-s-destructive`
            : "",
        ].filter(Boolean);
        return classes.length > 0 ? classes.join(" ") : undefined;
      }}
      selection={{
        selectedIds: Object.keys(selectedIds),
        onSelectOne: (id: string) => {
          const found = logs.find((l) => String(l.id) === id);
          if (found) onToggleLog(found);
        },
        onSelectAll: () => onToggleAllVisible(!allVisibleSelected),
        allSelected: allVisibleSelected,
        someSelected: someVisibleSelected,
        selectAllAriaLabel: t("messaging.selectAllVisible"),
        selectRowAriaLabel: (log) =>
          t("messaging.selectRecipient", { name: getRecipientName(log.contactId) }),
      }}
      columnResize={{
        getColumnWidth,
        onColumnResize: setColumnWidth,
      }}
      renderRowActions={(log) => {
        const recipientName = getRecipientName(log.contactId);
        return (
          <RowActionsMenu
            triggerLabel={t("common.actionsFor", { name: recipientName })}
            items={[
              ...(onViewLog
                ? [
                    {
                      id: "view",
                      label: t("common.details"),
                      icon: Eye,
                      onSelect: () => onViewLog(log),
                    },
                  ]
                : []),
              ...(canWrite
                ? [
                    {
                      id: "resend",
                      label: t("messaging.resend"),
                      icon: RotateCcw,
                      onSelect: () => onResendLog(log),
                    },
                  ]
                : []),
            ]}
          />
        );
      }}
      footerCount={{
        selectedCountLabel: t("messaging.selectedCount", { count: selectedCount }),
        pageCountLabel,
      }}
    />
  );
}
