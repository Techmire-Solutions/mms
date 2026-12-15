import type React from "react";
import { AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { Button, Input } from "@mms/ui";
import { Alert } from "@mms/ui";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { ChangeEvent, RefObject } from "react";
import type { AppleContactsImportOutcome } from "../../hooks/useAppleContactsPanel.js";

export { AppleContactsPreviewList } from "./AppleContactsPreviewList.js";

export interface AppleContactsExportGuideProps {
  t: TranslationFunction;
}

export function AppleContactsExportGuide({ t }: AppleContactsExportGuideProps): React.JSX.Element {
  return (
    <div className="rounded-lg bg-muted/30 border border-border p-3 text-xs text-muted-foreground space-y-1">
      <p className="font-semibold text-foreground">{t("contacts.sync.appleExportTitle")}</p>
      <ol className="list-decimal list-inside space-y-0.5">
        <li>{t("contacts.sync.appleExportStep1")}</li>
        <li>{t("contacts.sync.appleExportStep2")}</li>
        <li>{t("contacts.sync.appleExportStep3")}</li>
        <li>{t("contacts.sync.appleExportStep4")}</li>
      </ol>
    </div>
  );
}

export interface AppleContactsImportResultProps {
  result: AppleContactsImportOutcome;
  t: TranslationFunction;
}

const MAX_LISTED_FAILURES = 10;

export function AppleContactsImportResult({
  result,
  t,
}: AppleContactsImportResultProps): React.JSX.Element {
  const failed = result.failed ?? 0;
  const failures = result.failures ?? [];
  return (
    <Alert
      icon={failed > 0 ? AlertTriangle : CheckCircle2}
      tone={failed > 0 ? "warning" : "success"}
      role={failed > 0 ? "alert" : "status"}
      density="compact"
      title={t("contacts.sync.importComplete")}
      description={
        <>
          {t("contacts.sync.importedCount", { count: result.imported })}
          {result.skipped > 0
            ? ` · ${t("contacts.sync.skippedCount", { count: result.skipped })}`
            : ""}
          {failed > 0 ? ` · ${t("module.import.failedRows", { count: failed })}` : ""}
          {failures.length > 0 ? (
            <span className="mt-1 block space-y-0.5 text-start">
              {failures.slice(0, MAX_LISTED_FAILURES).map((reason, index) => (
                <span key={`${index}-${reason}`} className="block break-words">
                  {reason}
                </span>
              ))}
              {failures.length > MAX_LISTED_FAILURES ? (
                <span className="block">
                  {t("module.import.andMoreIssues", {
                    count: failures.length - MAX_LISTED_FAILURES,
                  })}
                </span>
              ) : null}
            </span>
          ) : null}
        </>
      }
    />
  );
}

export interface AppleContactsExportBarProps {
  contactCount: number;
  exporting?: boolean;
  onExport: () => void;
  t: TranslationFunction;
}

export function AppleContactsExportBar({
  contactCount,
  exporting,
  onExport,
  t,
}: AppleContactsExportBarProps): React.JSX.Element {
  return (
    <div className="border-t border-border pt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <span className="min-w-0 text-xs text-muted-foreground">
        {t("contacts.sync.exportAppleHint")}
      </span>
      <Button
        type="button"
        variant="outline"
        onClick={onExport}
        disabled={contactCount === 0 || Boolean(exporting)}
        aria-busy={exporting}
        className="flex w-full sm:w-auto shrink-0 items-center gap-1.5 px-3.5 min-h-11 rounded-xl text-xs font-semibold shadow-none"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{t("contacts.sync.exportVcf", { count: contactCount })}</span>
      </Button>
    </div>
  );
}

export interface AppleContactsFileInputProps {
  fileRef: RefObject<HTMLInputElement | null>;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  t: TranslationFunction;
  /** Distinct DOM id per host (panel vs import dialog) to avoid duplicate ids. */
  inputId?: string;
  accept?: string;
}

export function AppleContactsFileInput({
  fileRef,
  onChange,
  t,
  inputId = "contacts-vcf-import-file-input",
  accept = ".vcf,text/vcard,.csv,text/csv",
}: AppleContactsFileInputProps): React.JSX.Element {
  return (
    <Input
      id={inputId}
      name="contactsVcfFile"
      ref={fileRef}
      type="file"
      accept={accept}
      className="hidden"
      onChange={onChange}
      aria-label={t("contacts.sync.uploadVcf")}
    />
  );
}
