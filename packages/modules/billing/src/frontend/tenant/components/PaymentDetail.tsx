import React from "react";
import { Banknote } from "lucide-react";
import { formatDate, type Payment } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import {
  DetailDrawerArchivedBanner,
  DetailDrawerRestoreOrEditAction,
} from "@mms/fe-core/components/DetailDrawerArchiveChrome";
import { DetailSectionCard } from "@mms/fe-core/components/DetailSectionCard";
import { DetailAttributeRow } from "@mms/fe-core/components/DetailAttributeRow";
import { useFinanceCurrency } from "../host/useCurrency.js";
import { formatDocumentAmount } from "../lib/documentAmount";

export interface PaymentDetailProps {
  payment: Payment;
  onClose: () => void;
  onEdit?: (payment: Payment) => void;
  canDelete?: boolean;
  onRestore?: (id: string) => void | Promise<void>;
}

export const PaymentDetail = function PaymentDetail({
  payment,
  onClose,
  onEdit,
  canDelete = false,
  onRestore,
}: PaymentDetailProps): React.JSX.Element {
  const { t } = useTranslation();
  const { formatCurrency } = useFinanceCurrency();
  const isArchived = !!payment.deletedAt;

  return (
    <DetailDrawerShell
      open
      onClose={onClose}
      title={t("finance.payments.detail.title")}
      subtitle={payment.studentName || "—"}
      icon={Banknote}
      headerExtra={isArchived && <DetailDrawerArchivedBanner deletedAt={payment.deletedAt} />}
      headerActions={
        <DetailDrawerRestoreOrEditAction
          isArchived={isArchived}
          canEdit={!!onEdit}
          canRestore={canDelete}
          onEdit={() => onEdit?.(payment)}
          onRestore={() => onRestore?.(payment.id)}
          restoreLabel={t("common.restore")}
          editLabel={t("common.edit")}
        />
      }
    >
      <div className="flex flex-col gap-6 py-6">
        <DetailSectionCard
          title={t("finance.payments.detail.overview")}
          className="overflow-hidden divide-y divide-border"
        >
          <DetailAttributeRow
            label={t("finance.fields.payment.invoiceId")}
            value={payment.invoiceId}
          />
          <DetailAttributeRow
            label={t("finance.fields.payment.student")}
            value={payment.studentName}
          />
          <DetailAttributeRow
            label={t("finance.fields.payment.amount")}
            value={formatDocumentAmount(payment, payment.amount, formatCurrency)}
          />
          <DetailAttributeRow
            label={t("finance.fields.payment.date")}
            value={payment.date ? formatDate(payment.date) : "—"}
          />
          <DetailAttributeRow label={t("finance.fields.payment.method")} value={payment.method} />
          <DetailAttributeRow
            label={t("finance.fields.payment.receivedBy")}
            value={payment.receivedBy || "—"}
          />
          <DetailAttributeRow
            label={t("finance.fields.payment.note")}
            value={payment.note || "—"}
          />
        </DetailSectionCard>
      </div>
    </DetailDrawerShell>
  );
};
