import type React from "react";
import { ArrowLeft, UserPlus, AlertTriangle, Upload, FileSpreadsheet } from "lucide-react";
import { Button } from "@mms/ui";
import { ExportFormatMenu } from "@mms/ui/app/ExportFormatMenu";
import {
  useExportFormatOptions,
  type ModuleExportFileFormat,
} from "@mms/fe-core/lib/useExportFormatOptions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";

export interface ContactsPageHeaderActionsProps {
  canExport: boolean;
  canRead: boolean;
  canWrite: boolean;
  viewingDeleted: boolean;
  openingDuplicates: boolean;
  /** Server export in flight — the CTA shows a spinner and blocks re-entry. */
  isExporting?: boolean;
  onOpenDuplicates: () => void;
  /** Exports the current view (all or filtered) in the chosen format. */
  onExport: (format: ModuleExportFileFormat) => void | Promise<void>;
  /** Opens the vCard import dialog (`contacts.write`). */
  onImport: () => void;
  /** Opens the CSV import dialog (`contacts.write`). */
  onImportCsv?: () => void;
  onAddContact: () => void;
  onExitTrash?: () => void;
}

export function ContactsPageHeaderActions({
  canExport,
  canRead,
  canWrite,
  viewingDeleted,
  openingDuplicates,
  isExporting = false,
  onOpenDuplicates,
  onExport,
  onImport,
  onImportCsv,
  onAddContact,
  onExitTrash,
}: ContactsPageHeaderActionsProps): React.JSX.Element {
  const { t } = useTranslation();
  const exportFormats = useExportFormatOptions(onExport);

  return (
    <>
      {viewingDeleted && onExitTrash && (
        <Button variant="outline" icon={ArrowLeft} onClick={onExitTrash}>
          {t("contacts.trash.exitTrash")}
        </Button>
      )}
      {canRead && !viewingDeleted && (
        <Button
          variant="ghost"
          icon={AlertTriangle}
          onClick={onOpenDuplicates}
          loading={openingDuplicates}
          aria-busy={openingDuplicates}
        >
          {t("contacts.duplicates")}
        </Button>
      )}
      {canExport && !viewingDeleted && exportFormats && (
        <ExportFormatMenu
          label={t("common.export")}
          formats={exportFormats}
          isPending={isExporting}
        />
      )}
      {canWrite &&
        !viewingDeleted &&
        (onImportCsv ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" icon={Upload}>
                {t("contacts.import")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={onImportCsv}>
                <FileSpreadsheet className="w-4 h-4 me-2 text-muted-foreground" aria-hidden />
                <span>{t("contacts.importCsv")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onImport}>
                <Upload className="w-4 h-4 me-2 text-muted-foreground" aria-hidden />
                <span>{t("contacts.importVcf")}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button variant="ghost" icon={Upload} onClick={onImport}>
            {t("contacts.import")}
          </Button>
        ))}
      {canWrite && !viewingDeleted && (
        <Button variant="primary" icon={UserPlus} onClick={onAddContact}>
          {t("contacts.addContact")}
        </Button>
      )}
    </>
  );
}
