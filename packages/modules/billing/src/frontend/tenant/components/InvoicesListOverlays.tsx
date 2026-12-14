import React from "react";
import { ModuleOverlayLoadingFallback } from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import { ModuleTrashConfirmDialogs } from "@mms/fe-core/components/ModuleTrashConfirmDialogs";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { MessagingTarget } from "../host/useMessageComposerState";

const MessageComposer = React.lazy(() => import("../host/TenantMessageComposer.js"));

export interface InvoicesListOverlaysProps {
  messagingTarget: MessagingTarget | null;
  closeComposer: () => void;
  pendingDeleteId: string | null;
  onPendingDeleteIdChange: (id: string | null) => void;
  confirmBulkOpen: boolean;
  onConfirmBulkOpenChange: (open: boolean) => void;
  showDeleted: boolean;
  selectedIds: string[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onBulkRestore?: (ids: string[]) => void;
  onClearSelection?: () => void;
  t: TranslationFunction;
}

export function InvoicesListOverlays({
  messagingTarget,
  closeComposer,
  pendingDeleteId,
  onPendingDeleteIdChange,
  confirmBulkOpen,
  onConfirmBulkOpenChange,
  showDeleted,
  selectedIds,
  onDelete,
  onBulkDelete,
  onBulkRestore,
  onClearSelection,
  t,
}: InvoicesListOverlaysProps): React.JSX.Element {
  return (
    <>
      {messagingTarget && (
        <React.Suspense fallback={<ModuleOverlayLoadingFallback />}>
          <MessageComposer
            channel={messagingTarget.channel}
            recipients={messagingTarget.recipients}
            onClose={closeComposer}
          />
        </React.Suspense>
      )}
      <ModuleTrashConfirmDialogs
        pendingTrashId={pendingDeleteId}
        onPendingTrashIdChange={onPendingDeleteIdChange}
        confirmBulkOpen={confirmBulkOpen}
        onConfirmBulkOpenChange={onConfirmBulkOpenChange}
        showDeleted={showDeleted}
        selectedCount={selectedIds.length}
        i18nNamespace="finance"
        onConfirmRowTrash={() => {
          if (pendingDeleteId) onDelete?.(pendingDeleteId);
          onPendingDeleteIdChange(null);
        }}
        onConfirmBulkTrash={() => {
          if (showDeleted) onBulkRestore?.(selectedIds);
          else onBulkDelete?.(selectedIds);
          onClearSelection?.();
          onConfirmBulkOpenChange(false);
        }}
        labels={{
          singleDescription: t("finance.trash.deleteInvoiceConfirm"),
        }}
      />
    </>
  );
}
