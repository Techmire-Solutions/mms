import React, { useRef } from "react";
import { Printer, Send } from "lucide-react";
import { formatDate } from "@mms/contracts";
import type { Denomination, Distribution } from "../lib/hasanatData";
import { useTranslation } from "@mms/fe-core/i18n";
import { useBranding } from "../hooks/useBranding";
import { Button } from "@mms/ui";
import { notify } from "@mms/fe-core/notify";
import { useDocumentTemplate } from "@mms/fe-core/documentTemplates/useDocumentTemplates";
import { TemplateDocumentPreview } from "@mms/fe-core/components/template-editor/TemplateDocumentPreview";
import { printTemplateDocument } from "@mms/fe-core/components/template-editor/templateDocumentPrint";
import { DEFAULT_HASANAT_TEMPLATE, HASANAT_TEMPLATE_STORAGE_KEY } from "../lib/hasanatTemplateData";
import { buildHasanatVoucherPayload } from "../lib/hasanatVoucherPayload";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { DetailSectionCard } from "@mms/fe-core/components/DetailSectionCard";
import { DetailAttributeRow } from "@mms/fe-core/components/DetailAttributeRow";

export interface DistributionDetailProps {
  distribution: Distribution;
  /** Denomination of the issued batch, used to compute the voucher's total points. */
  denomination?: Denomination | null;
  onClose: () => void;
  onEdit?: (distribution: Distribution) => void;
  canDelete?: boolean;
  onRestore?: (id: string) => void | Promise<void>;
}

export const DistributionDetail = function DistributionDetail({
  distribution,
  denomination = null,
  onClose,
  onEdit,
  canDelete = false,
  onRestore,
}: DistributionDetailProps) {
  const { t, language, isRtl } = useTranslation();
  const branding = useBranding();
  const { template } = useDocumentTemplate(HASANAT_TEMPLATE_STORAGE_KEY, DEFAULT_HASANAT_TEMPLATE);
  const printRef = useRef<HTMLDivElement>(null);
  const isArchived = !!distribution.deletedAt;
  const statusLabel =
    distribution.status === "active"
      ? t("hasanat.status.active")
      : distribution.status === "redeemed"
        ? t("hasanat.status.redeemed")
        : distribution.status === "returned"
          ? t("hasanat.status.returned")
          : distribution.status;
  const voucherPayload = buildHasanatVoucherPayload({
    distribution,
    denomination,
    institution: branding.madrasaName,
  });

  return (
    <DetailDrawerShell
      open
      onClose={onClose}
      title={t("hasanat.detail.title")}
      subtitle={distribution.recipientName || "—"}
      icon={Send}
      archived={{
        deletedAt: distribution.deletedAt,
        canEdit: Boolean(onEdit),
        canRestore: canDelete,
        onEdit: onEdit ? () => onEdit(distribution) : undefined,
        onRestore: onRestore ? () => onRestore(distribution.id) : undefined,
      }}
      headerActions={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 px-3 text-xs"
            onClick={() => {
              const printed = printTemplateDocument({
                previewElement: printRef.current,
                template,
                windowTitle: t("hasanat.detail.printVoucher"),
                language,
                isRtl,
              });
              if (!printed) notify.error(t("templateEditor.exportFailed"));
            }}
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            {t("hasanat.detail.printVoucher")}
          </Button>
          <DetailDrawerShell.RestoreOrEditAction
            isArchived={isArchived}
            canEdit={Boolean(onEdit)}
            canRestore={canDelete}
            onEdit={onEdit ? () => onEdit(distribution) : undefined}
            onRestore={onRestore ? () => onRestore(distribution.id) : undefined}
            restoreLabel={t("common.restore")}
            editLabel={t("common.edit")}
          />
        </div>
      }
    >
      {/* Offscreen 1:1 voucher — the designed template is what prints. */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: -99999,
          left: -99999,
          pointerEvents: "none",
          zIndex: -9999,
        }}
      >
        <div ref={printRef}>
          <TemplateDocumentPreview
            template={template}
            data={voucherPayload}
            logoUrl={branding.logoUrl}
            isRtl={isRtl}
            showBoundary={false}
          />
        </div>
      </div>

      <div className="flex flex-col gap-6 py-6">
        <DetailSectionCard
          title={t("hasanat.detail.overview")}
          className="overflow-hidden divide-y divide-border"
        >
          <DetailAttributeRow
            label={t("hasanat.fields.denomination")}
            value={distribution.denominationName}
          />
          <DetailAttributeRow
            label={t("hasanat.fields.recipient")}
            value={distribution.recipientName}
          />
          <DetailAttributeRow label={t("hasanat.fields.quantity")} value={distribution.quantity} />
          <DetailAttributeRow label={t("hasanat.fields.status")} value={statusLabel} />
          <DetailAttributeRow
            label={t("hasanat.fields.issuedDate")}
            value={distribution.issuedDate ? formatDate(distribution.issuedDate) : "—"}
          />
          <DetailAttributeRow
            label={t("hasanat.fields.issuedBy")}
            value={distribution.issuedBy || "—"}
          />
          <DetailAttributeRow
            label={t("hasanat.fields.reason")}
            value={distribution.reason || "—"}
          />
        </DetailSectionCard>
      </div>
    </DetailDrawerShell>
  );
};
