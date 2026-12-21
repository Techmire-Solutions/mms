import type { ModuleExportFileFormat } from "@mms/fe-core/lib/useExportFormatOptions";
import { useState } from "react";
import { GraduationCap, BookOpen, IdCard } from "lucide-react";
import {
  ENROLLMENTS_MODULE_MANIFEST,
  STUDENTS_MODULE_MANIFEST,
  type Student,
  type StudentsBulkEnrollPlacement,
} from "@mms/contracts";
import { BulkSelectionBar } from "@mms/fe-core/components/BulkSelectionBar";
import { Button } from "@mms/ui";
import { type StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import { useTranslation } from "@mms/fe-core/i18n";
import { StudentsBulkEnrollModal } from "./StudentsBulkEnrollModal";
import type { StudentsSelectionTargets } from "../hooks/studentsSelectionTargets";
import { usePermissions } from "../host/usePermissions";

export interface StudentsBulkActionBarProps {
  selectedCount: number;
  viewingDeleted: boolean;
  canWrite: boolean;
  canDelete: boolean;
  canWriteMessaging?: boolean;
  canExport?: boolean;
  bulkActions?: readonly string[];
  selectedTargets: StudentsSelectionTargets;
  statusBadgeConfig: Record<string, StatusBadgeConfigItem>;
  onWhatsApp: (targets: Student[]) => void;
  onSms: (targets: Student[]) => void;
  onEmail: (targets: Student[]) => void;
  onBulkStatusChange?: (status: string) => void;
  onBulkEnroll?: (payload: StudentsBulkEnrollPlacement) => Promise<void | boolean> | void;
  isBulkEnrollPending?: boolean;
  onBulkPrintIdCards?: () => void;
  onBulkExport?: (format: ModuleExportFileFormat) => void;
  onRequestBulkDelete: () => void;
  onRequestBulkRestore: () => void;
  onClearSelection: () => void;
  /** Disables the bulk status action while the status mutation is pending. */
  statusPending?: boolean;
}

/** Students Work bulk bar — delegates core actions to BulkSelectionBar. */
export function StudentsBulkActionBar({
  selectedCount,
  viewingDeleted,
  canWrite,
  canDelete,
  canWriteMessaging = false,
  canExport = false,
  bulkActions = STUDENTS_MODULE_MANIFEST.work.bulkActions,
  selectedTargets,
  statusBadgeConfig,
  onWhatsApp,
  onSms,
  onEmail,
  onBulkStatusChange,
  onBulkEnroll,
  isBulkEnrollPending = false,
  onBulkPrintIdCards,
  onBulkExport,
  onRequestBulkDelete,
  onRequestBulkRestore,
  onClearSelection,
  statusPending = false,
}: StudentsBulkActionBarProps): React.JSX.Element {
  // Enrollments are a separately gated module; writing them from the students
  // surface requires the enrollment write permission (mirrors the server guard).
  const { can } = usePermissions();
  const canEnroll = can(ENROLLMENTS_MODULE_MANIFEST.permissions.write);
  const { t } = useTranslation();
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);

  return (
    <>
      <BulkSelectionBar<Student>
        selectedCount={selectedCount}
        viewingDeleted={viewingDeleted}
        canWrite={canWrite}
        canDelete={canDelete}
        canExport={canExport}
        canWriteMessaging={canWriteMessaging}
        leadingIcon={GraduationCap}
        i18nNamespace="students"
        bulkActions={bulkActions}
        onClearSelection={onClearSelection}
        onRequestBulkDelete={onRequestBulkDelete}
        onRequestBulkRestore={onRequestBulkRestore}
        onBulkExport={onBulkExport}
        statusConfig={statusBadgeConfig}
        onBulkStatusChange={onBulkStatusChange}
        statusPending={statusPending}
        messagingTargets={selectedTargets}
        onWhatsApp={onWhatsApp}
        onSms={onSms}
        onEmail={onEmail}
        extraActions={
          !viewingDeleted && (onBulkEnroll || onBulkPrintIdCards) ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              {canWrite && canEnroll && onBulkEnroll && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEnrollModalOpen(true)}
                  disabled={isBulkEnrollPending}
                  className="min-h-11 gap-1.5 px-3 font-medium text-xs border-border/60 hover:bg-muted/80"
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden />
                  <span>{t("students.bulkEnroll")}</span>
                </Button>
              )}
              {onBulkPrintIdCards && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onBulkPrintIdCards}
                  className="min-h-11 gap-1.5 px-3 font-medium text-xs border-border/60 hover:bg-muted/80"
                >
                  <IdCard className="w-3.5 h-3.5" aria-hidden />
                  <span>{t("students.bulkPrintIdCards")}</span>
                </Button>
              )}
            </div>
          ) : undefined
        }
      />

      {enrollModalOpen && canEnroll && onBulkEnroll && (
        <StudentsBulkEnrollModal
          open={enrollModalOpen}
          onClose={() => setEnrollModalOpen(false)}
          selectedCount={selectedCount}
          onConfirm={onBulkEnroll}
          isPending={isBulkEnrollPending}
        />
      )}
    </>
  );
}
