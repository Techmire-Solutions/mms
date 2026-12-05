import React from "react";
import { DocumentTemplateEditor } from "@mms/fe-core/components/DocumentTemplateEditor";
import { useTranslation } from "@mms/fe-core/i18n";
import {
  buildWorkshopCertificatePayload,
  DEFAULT_WORKSHOP_CERTIFICATE_TEMPLATE,
  WORKSHOP_CERTIFICATE_FIELDS,
  WORKSHOP_CERTIFICATE_TEMPLATE_KEY,
} from "../lib/workshopCertificateTemplate";

export interface WorkshopCertificateTemplateEditorProps {
  onClose: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  fullscreen?: boolean;
}

/** Setup wrapper that persists the certificate layout through the generic template API. */
export function WorkshopCertificateTemplateEditor({
  onClose,
  onDirtyChange,
  fullscreen = false,
}: WorkshopCertificateTemplateEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  // Keep the editor preview realistic — a certificate dated 2099 reads like a bug.
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const isoDate = (date: Date): string => date.toISOString().slice(0, 10);
  const sampleData = buildWorkshopCertificatePayload(
    {
      contactName: "Amina Rahman",
      certificateIssuedAt: today.toISOString(),
      completedAt: yesterday.toISOString(),
    },
    {
      title: "Advanced Calligraphy",
      startDate: isoDate(yesterday),
      endDate: isoDate(today),
    },
    {
      heading: t("workshops.certificate.heading"),
      statement: t("workshops.certificate.statement"),
      issuedLabel: t("workshops.certificate.issuedOn"),
    },
  );

  return (
    <DocumentTemplateEditor
      templateKey={WORKSHOP_CERTIFICATE_TEMPLATE_KEY}
      defaultTemplate={DEFAULT_WORKSHOP_CERTIFICATE_TEMPLATE}
      title={t("workshops.certificateTemplate.title")}
      savedMessage={t("workshops.certificateTemplate.saved")}
      availableFields={WORKSHOP_CERTIFICATE_FIELDS}
      sampleData={sampleData}
      onClose={onClose}
      onDirtyChange={onDirtyChange}
      fullscreen={fullscreen}
    />
  );
}
