import type React from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { formatDate } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useReducedMotion } from "@mms/fe-core/tenant";
import { RowActionsMenu } from "@mms/ui/app/RowActionsMenu";
import { DirectoryCardMetaTile } from "@mms/ui/app/DirectoryCardMetaTile";
import { ModuleDirectoryCards } from "@mms/fe-core/components/ModuleDirectoryCards";
import { EntityCard } from "@mms/fe-core/components/EntityCard";
import { DirectoryEntityCard } from "@mms/fe-core/components/DirectoryEntityCard";
import { StatusBadge, type StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import type { Payment } from "../lib/financeData";
import { formatDocumentAmount } from "../lib/documentAmount";

export interface PaymentsListCardsProps {
  payments: Payment[];
  selectedIds: string[];
  isColumnVisible: (key: string) => boolean;
  canDelete: boolean;
  showDeleted: boolean;
  methodConfig: Record<string, StatusBadgeConfigItem>;
  formatCurrency: (amount: number) => string;
  onTogglePayment: (paymentId: string, checked: boolean) => void;
  onRequestDelete: (paymentId: string) => void;
  onRestore?: (paymentId: string) => void;
  onToggleSelectAll?: (checked: boolean) => void;
  allSelected?: boolean;
}

/** Work directory card — DirectoryEntityCard SSOT (do not hand-compose EntityCard). */
function PaymentCard({
  payment,
  isColumnVisible,
  canDelete,
  showDeleted,
  methodConfig,
  formatCurrency,
  selectedIds,
  onTogglePayment,
  onRequestDelete,
  onRestore,
  reducedMotion,
}: {
  payment: Payment;
  isColumnVisible: (key: string) => boolean;
  canDelete: boolean;
  showDeleted: boolean;
  methodConfig: Record<string, StatusBadgeConfigItem>;
  formatCurrency: (amount: number) => string;
  selectedIds: string[];
  onTogglePayment: (id: string, checked: boolean) => void;
  onRequestDelete: (id: string) => void;
  onRestore?: (id: string) => void;
  reducedMotion: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const displayName = payment.studentName || t("finance.payments");

  const trailingActions = canDelete ? (
    <RowActionsMenu
      triggerLabel={t("common.actionsFor", { name: displayName })}
      triggerVariant="card"
      items={
        showDeleted
          ? [
              {
                id: "restore",
                label: t("finance.trash.restore"),
                icon: RotateCcw,
                onSelect: () => onRestore?.(payment.id),
              },
            ]
          : [
              {
                id: "delete",
                label: t("common.delete"),
                icon: Trash2,
                tone: "destructive",
                onSelect: () => onRequestDelete(payment.id),
              },
            ]
      }
    />
  ) : null;

  return (
    <DirectoryEntityCard
      entity={payment}
      selectedIds={selectedIds}
      canSelect={canDelete}
      onToggleSelected={onTogglePayment}
      reducedMotion={reducedMotion}
      accentClassName="bg-success/60 group-hover:bg-success"
      header={{
        displayName,
        subtitle:
          isColumnVisible("invoice") && payment.invoiceId ? (
            <p className="font-mono text-xs text-muted-foreground truncate">{payment.invoiceId}</p>
          ) : undefined,
      }}
      metadataSlot={
        <EntityCard.MetaGrid>
          {isColumnVisible("amount") && (
            <DirectoryCardMetaTile label={t("finance.columns.amount")}>
              <span className="font-bold text-success">
                {formatDocumentAmount(payment, payment.amount, formatCurrency)}
              </span>
            </DirectoryCardMetaTile>
          )}
          {isColumnVisible("date") && (
            <DirectoryCardMetaTile label={t("finance.columns.paymentDate")}>
              {formatDate(payment.date)}
            </DirectoryCardMetaTile>
          )}
          {isColumnVisible("method") && (
            <DirectoryCardMetaTile label={t("finance.columns.method")}>
              <StatusBadge status={payment.method} config={methodConfig} size="sm" />
            </DirectoryCardMetaTile>
          )}
          {isColumnVisible("receivedBy") && (
            <DirectoryCardMetaTile label={t("finance.columns.receivedBy")}>
              {payment.receivedBy || "—"}
            </DirectoryCardMetaTile>
          )}
          {isColumnVisible("note") && (
            <DirectoryCardMetaTile label={t("finance.columns.note")}>
              {payment.note || "—"}
            </DirectoryCardMetaTile>
          )}
        </EntityCard.MetaGrid>
      }
      actions={trailingActions}
    />
  );
}

export function PaymentsListCards({
  payments,
  selectedIds,
  isColumnVisible,
  canDelete,
  showDeleted,
  methodConfig,
  formatCurrency,
  onTogglePayment,
  onRequestDelete,
  onRestore,
  onToggleSelectAll,
  allSelected = false,
}: PaymentsListCardsProps): React.JSX.Element {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const someSelected = selectedIds.length > 0 && selectedIds.length < payments.length;

  return (
    <ModuleDirectoryCards
      items={payments}
      selectedIds={selectedIds}
      onSelectAll={
        canDelete && onToggleSelectAll ? () => onToggleSelectAll(!allSelected) : undefined
      }
      allSelected={allSelected}
      someSelected={someSelected}
      selectAllLabel={t("finance.table.selectAll")}
      deselectAllLabel={t("common.deselect")}
      selectedCountLabel={t("finance.trash.selected", { count: selectedIds.length })}
      checkboxIdPrefix="finance-payments"
      renderItem={(payment) => (
        <PaymentCard
          key={payment.id}
          payment={payment}
          isColumnVisible={isColumnVisible}
          canDelete={canDelete}
          showDeleted={showDeleted}
          methodConfig={methodConfig}
          formatCurrency={formatCurrency}
          selectedIds={selectedIds}
          onTogglePayment={onTogglePayment}
          onRequestDelete={onRequestDelete}
          onRestore={onRestore}
          reducedMotion={reducedMotion}
        />
      )}
    />
  );
}
