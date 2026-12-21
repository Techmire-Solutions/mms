import { UserPlus, Upload } from "lucide-react";
import { Button } from "@mms/ui";
import { ExportFormatMenu } from "@mms/ui/app/ExportFormatMenu";
import {
  useExportFormatOptions,
  type ModuleExportFileFormat,
} from "@mms/fe-core/lib/useExportFormatOptions";
import { useTranslation } from "@mms/fe-core/i18n";

export interface StudentsPageHeaderActionsProps {
  canExport: boolean;
  canWrite: boolean;
  viewingDeleted: boolean;
  /** Exports the current view (all or filtered) in the chosen format. */
  onExport: (format: ModuleExportFileFormat) => void | Promise<void>;
  /** Server export in flight. */
  isExporting?: boolean;
  onAddStudent: () => void;
  onImport?: () => void;
}

export function StudentsPageHeaderActions({
  canExport,
  canWrite,
  viewingDeleted,
  onExport,
  onAddStudent,
  onImport,
  isExporting = false,
}: StudentsPageHeaderActionsProps): React.JSX.Element {
  const { t } = useTranslation();
  const exportFormats = useExportFormatOptions(onExport);

  return (
    <>
      {canExport && !viewingDeleted && exportFormats ? (
        <ExportFormatMenu
          label={t("common.export")}
          formats={exportFormats}
          isPending={isExporting}
        />
      ) : null}
      {canWrite && !viewingDeleted && onImport ? (
        <Button variant="outline" icon={Upload} onClick={onImport}>
          {t("common.import")}
        </Button>
      ) : null}
      {canWrite && !viewingDeleted ? (
        <Button variant="primary" icon={UserPlus} onClick={onAddStudent}>
          {t("action.addStudent")}
        </Button>
      ) : null}
    </>
  );
}
