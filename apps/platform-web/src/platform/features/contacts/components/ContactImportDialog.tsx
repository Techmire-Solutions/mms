import React, { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@mms/ui";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { DashedFileDropZone } from "@mms/ui/app/DashedFileDropZone";
import { useTranslation } from "@mms/fe-core/i18n";
import { triggerFileDownload } from "@/lib/download";
import { platformContactsTransferSchema, type PlatformContactCreateInput } from "@mms/contracts";
import { useCreatePlatformContact } from "@/platform/features/contacts/hooks/usePlatformContacts";
import { parseContactsCsv } from "@/platform/features/contacts/lib/parseContactsCsv";
import {
  importContactRows,
  type FailedContactRow,
} from "@/platform/features/contacts/lib/importContactRows";

/** CSV import dialog (small-batch, synchronous) for the platform contact directory. */
export function ContactImportDialog({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (count: number) => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const create = useCreatePlatformContact();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<PlatformContactCreateInput[]>([]);
  const [errors, setErrors] = useState<Array<{ row: number; error: string }>>([]);
  const [importFailures, setImportFailures] = useState<FailedContactRow[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [importing, setImporting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleFile = async (file: File | null): Promise<void> => {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const result = parseContactsCsv(text);
    setRows(result.rows);
    setErrors(result.errors);
    setImportFailures([]);
    setFormError(null);
    setSkipped(result.skipped);
  };

  const downloadTemplate = (): void => {
    const blob = new Blob([platformContactsTransferSchema.generateTemplate()], {
      type: "text/csv;charset=utf-8;",
    });
    triggerFileDownload(blob, platformContactsTransferSchema.defaultFilename);
  };

  const handleImport = async (): Promise<void> => {
    if (importing || rows.length === 0) return;
    setImporting(true);
    setFormError(null);
    setImportFailures([]);
    try {
      const { imported, failures, remaining } = await importContactRows(rows, (input) =>
        create.mutateAsync(input),
      );
      setRows(remaining);
      setImportFailures(failures);
      if (imported > 0) onImported(imported);
      if (failures.length === 0) {
        onClose();
        return;
      }
      setFormError(
        t("module.import.importedOfTotal", {
          imported: String(imported),
          total: String(imported + failures.length),
        }),
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <FormModal
      open
      onClose={onClose}
      title={t("platform.contacts.importTitle")}
      saveLabel={t("platform.contacts.import")}
      onSave={handleImport}
      isDirty={fileName !== null}
      error={formError ?? undefined}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("settings.unsavedChanges")}
      saving={importing || create.isPending}
      saveDisabled={rows.length === 0 || errors.length > 0 || importing}
      tall
    >
      <div className="space-y-4">
        <Field id="contact-import-file" label={t("platform.contacts.importFile")}>
          <DashedFileDropZone
            isDragging={isDragging}
            onDraggingChange={setIsDragging}
            onFiles={(files) => void handleFile(files?.[0] ?? null)}
            fileInputRef={inputRef}
            icon={Upload}
            title={t("platform.contacts.importFile")}
            description={t("platform.contacts.importHint")}
            inputAriaLabel={t("platform.contacts.importFile")}
            inputId="contact-import-file"
            inputName="file"
            accept=".csv,text/csv"
            className="bg-card cursor-pointer"
          />
        </Field>

        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={Download}
          onClick={downloadTemplate}
        >
          {t("platform.contacts.downloadTemplate")}
        </Button>

        {fileName ? (
          <div className="text-sm text-muted-foreground">
            {t("platform.contacts.importPreview", {
              count: String(rows.length),
              skipped: String(skipped),
            })}
          </div>
        ) : null}

        {errors.length > 0 ? (
          <ul className="space-y-1 text-sm text-destructive">
            {errors.slice(0, 10).map((error) => (
              <li key={`${error.row}-${error.error}`}>
                {t("platform.contacts.importRowError", { row: String(error.row) })}: {error.error}
              </li>
            ))}
          </ul>
        ) : null}

        {importFailures.length > 0 ? (
          <div className="space-y-1 text-sm text-destructive" role="alert">
            <p className="font-medium">
              {t("module.import.failedRows", { count: String(importFailures.length) })}
            </p>
            <ul className="space-y-1">
              {importFailures.slice(0, 10).map((failure) => (
                <li key={`${failure.row}-${failure.error}`}>
                  {t("platform.contacts.importRowError", { row: String(failure.row) })}:{" "}
                  {failure.error}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </FormModal>
  );
}
