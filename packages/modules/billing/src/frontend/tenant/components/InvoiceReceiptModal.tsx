/**
 * @file InvoiceReceiptModal.tsx
 * @description Finance receipt preview and print, rendered from the tenant's saved
 * fee-receipt template (`/api/templates/:key`) with the factory layout as fallback.
 */

import React, { useEffect, useRef, useState } from "react";
import { Printer, ReceiptText, FileCode2, CloudUpload } from "lucide-react";
import { formatMoney, getPageDimensions } from "@mms/contracts";
import type { Invoice } from "../lib/financeData";
import { Button } from "@mms/ui";
import { Modal } from "@mms/fe-core/components/Modal";
import { useTranslation } from "@mms/fe-core/i18n";
import { useBranding } from "../host/useBranding";
import { notify } from "@mms/fe-core/notify";
import { useDocumentTemplate } from "@mms/fe-core/documentTemplates/useDocumentTemplates";
import { TemplateDocumentPreview } from "@mms/fe-core/components/template-editor/TemplateDocumentPreview";
import { printTemplateDocument } from "@mms/fe-core/components/template-editor/templateDocumentPrint";
import { DEFAULT_FINANCE_TEMPLATE, FINANCE_TEMPLATE_STORAGE_KEY } from "../lib/financeTemplateData";
import { buildFinanceReceiptPayload } from "../lib/financeReceiptPayload";
import { limitReceiptPrintBatch } from "../lib/receiptPrintBatch";
import { useInvoiceReceiptActions } from "../hooks/useInvoiceReceiptActions";

export interface InvoiceReceiptModalProps {
  invoices: Invoice[];
  onClose: () => void;
}

export const InvoiceReceiptModal = function InvoiceReceiptModal({
  invoices,
  onClose,
}: InvoiceReceiptModalProps): React.JSX.Element {
  const { t, language, isRtl } = useTranslation();
  const branding = useBranding();
  const { template } = useDocumentTemplate(FINANCE_TEMPLATE_STORAGE_KEY, DEFAULT_FINANCE_TEMPLATE);
  const printRef = useRef<HTMLDivElement>(null);
  const [previewElement, setPreviewElement] = useState<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(1);
  const { handleExportTypst, handleExportZoho } = useInvoiceReceiptActions(
    invoices,
    branding.madrasaName,
  );

  const size = getPageDimensions(template.pageSize, template.orientation);

  useEffect(() => {
    if (!previewElement) return;
    const updateScale = () => {
      // p-4 leaves 16px of padding on each side; scale the page down rather than
      // clipping it (RTL scroll containers otherwise start at the right edge).
      const available = previewElement.clientWidth - 32;
      setPreviewScale(Math.min(1, Math.max(0.25, available / size.width)));
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(previewElement);
    return () => observer.disconnect();
  }, [previewElement, size.width]);
  const allPayloads = invoices.map((invoice) => {
    const payload = buildFinanceReceiptPayload(invoice, branding.madrasaName);
    const formatAmount = (value: string): string =>
      formatMoney(value, invoice.currency, { useSymbol: true });
    return {
      ...payload,
      totalAmount: `${t("finance.receipt.total")}: ${formatAmount(payload.totalAmount)}`,
      paidAmount: t("finance.paidAmount", { amount: formatAmount(payload.paidAmount) }),
      balance: t("finance.balance", { balance: formatAmount(payload.balance) }),
      feeItems: payload.feeItems.map((item) => ({
        ...item,
        amount: formatAmount(item.amount),
        paid: item.paid ? formatAmount(item.paid) : "",
      })),
    };
  });
  // Both the offscreen print copy and the preview render one page per invoice, so
  // an unbounded selection would build hundreds of pages in the DOM/spooler.
  const batch = limitReceiptPrintBatch(allPayloads);
  const payloads = batch.items;
  const title = invoices.length > 1 ? t("finance.printReceipts") : t("finance.printReceipt");

  const handlePrint = () => {
    if (batch.capped) {
      notify.warning(
        t("finance.receipt.batchCapped", {
          printed: batch.items.length,
          total: allPayloads.length,
        }),
      );
    }
    const printed = printTemplateDocument({
      previewElement: printRef.current,
      template,
      windowTitle: title,
      language,
      isRtl,
    });
    if (!printed) notify.error(t("templateEditor.exportFailed"));
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      subtitle={`(${invoices.length})`}
      icon={ReceiptText}
      size="lg"
      hideFooter
      panelClassName="print:shadow-none print:border-0"
      headerActions={
        <div className="flex items-center gap-2 print:hidden">
          <Button
            size="sm"
            variant="outline"
            onClick={handleExportTypst}
            className="gap-1.5"
            title={t("templateEditor.exportTypst")}
          >
            <FileCode2 className="w-3.5 h-3.5 text-info" aria-hidden />
            <span>{t("templateEditor.typst")}</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleExportZoho}
            className="gap-1.5"
            title={t("templateEditor.exportZoho")}
          >
            <CloudUpload className="w-3.5 h-3.5 text-warning" aria-hidden />
            <span>{t("templateEditor.zoho")}</span>
          </Button>
          <Button size="sm" onClick={handlePrint} className="gap-1.5">
            <Printer className="w-3.5 h-3.5" aria-hidden />
            {t("finance.printReceipt")}
          </Button>
        </div>
      }
    >
      {/* Offscreen 1:1 copy — the print source, without preview-only chrome. */}
      <div
        aria-hidden="true"
        className="print:hidden"
        style={{
          position: "fixed",
          top: -99999,
          left: -99999,
          pointerEvents: "none",
          zIndex: -9999,
        }}
      >
        <div ref={printRef} style={{ direction: isRtl ? "rtl" : "ltr" }}>
          {payloads.map((payload, index) => (
            <TemplateDocumentPreview
              key={`print-${invoices[index]?.id ?? index}`}
              template={template}
              data={payload}
              logoUrl={branding.logoUrl}
              isRtl={isRtl}
              showBoundary={false}
              breakAfter={index < payloads.length - 1}
            />
          ))}
        </div>
      </div>

      {batch.capped && (
        <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-2 text-xs">
          {t("finance.receipt.batchCapped", {
            printed: batch.items.length,
            total: allPayloads.length,
          })}
        </p>
      )}
      <div
        ref={setPreviewElement}
        role="region"
        tabIndex={0}
        aria-label={title}
        className="mx-auto max-h-scroll-pane space-y-6 overflow-auto rounded-xl border border-dashed border-border bg-muted/20 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ direction: isRtl ? "rtl" : "ltr" }}
      >
        {payloads.map((payload, index) => (
          <div
            key={invoices[index]?.id ?? index}
            className="mx-auto"
            style={{ width: size.width * previewScale, height: size.height * previewScale }}
          >
            <TemplateDocumentPreview
              template={template}
              data={payload}
              logoUrl={branding.logoUrl}
              isRtl={isRtl}
              scale={previewScale}
              showBoundary
            />
          </div>
        ))}
      </div>
    </Modal>
  );
};

export default InvoiceReceiptModal;
