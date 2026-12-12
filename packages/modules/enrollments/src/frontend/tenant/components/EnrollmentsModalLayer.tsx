import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { EnrollmentDetail } from "./EnrollmentDetail";
import { EnrollmentsListConfirmDialogs } from "./EnrollmentsListConfirmDialogs";
import { EnrollmentWizard } from "./EnrollmentWizard";
import type { Enrollment, EnrollmentInsert } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";

export interface EnrollmentsModalLayerProps {
  viewing: Enrollment | null;
  canWrite: boolean;
  canManage?: boolean;
  showDeleted: boolean;
  showWizard: boolean;
  copyDraft?: {
    sessionId?: string;
    classId?: string;
    sectionId?: string;
    notes?: string;
  } | null;
  pendingDeleteId: string | null;
  wizardTitle: string;
  onCloseViewing: () => void;
  onStatusChange: (id: string, newStatus: Enrollment["status"]) => void;
  onPaymentStatusChange: (id: string, newStatus: Enrollment["paymentStatus"]) => void;
  onCloseWizard: () => void;
  onCompleteWizard: (enrollment: EnrollmentInsert) => Promise<void>;
  onPendingDeleteChange: (id: string | null) => void;
  onConfirmDelete: (reason?: string) => void;
  bulkDeleteCount: number;
  bulkDeleteOpen: boolean;
  onBulkDeleteOpenChange: (open: boolean) => void;
  bulkRestoreOpen: boolean;
  onBulkRestoreOpenChange: (open: boolean) => void;
  onConfirmBulkDelete: (reason?: string) => void;
  onConfirmBulkRestore: () => void;
  canDelete?: boolean;
  onRestore?: (id: string) => void;
}

export function EnrollmentsModalLayer({
  viewing,
  canWrite,
  canManage = false,
  showDeleted,
  showWizard,
  copyDraft = null,
  pendingDeleteId,
  wizardTitle,
  onCloseViewing,
  onStatusChange,
  onPaymentStatusChange,
  onCloseWizard,
  onCompleteWizard,
  onPendingDeleteChange,
  onConfirmDelete,
  bulkDeleteCount,
  bulkDeleteOpen,
  onBulkDeleteOpenChange,
  bulkRestoreOpen,
  onBulkRestoreOpenChange,
  onConfirmBulkDelete,
  onConfirmBulkRestore,
  canDelete,
  onRestore,
}: EnrollmentsModalLayerProps): React.JSX.Element {
  const { t } = useTranslation();
  const [wizardSubmitting, setWizardSubmitting] = useState(false);
  const [wizardDirty, setWizardDirty] = useState(false);
  const closeWizard = () => {
    setWizardDirty(false);
    onCloseWizard();
  };

  return (
    <>
      <AnimatePresence>
        {viewing && (
          <ErrorBoundary>
            <EnrollmentDetail
              enrollment={viewing}
              canWrite={canWrite && !showDeleted}
              canManage={canManage && !showDeleted}
              canDelete={canDelete}
              onRestore={onRestore}
              onClose={onCloseViewing}
              onStatusChange={onStatusChange}
              onPaymentStatusChange={onPaymentStatusChange}
            />
          </ErrorBoundary>
        )}
      </AnimatePresence>

      <FormModal
        open={showWizard}
        onClose={closeWizard}
        title={wizardTitle}
        size="xl"
        hideFooter
        panelClassName="h-modal-tall max-h-modal-tall"
        // While the enrollment POST is in flight the modal must not be dismissible;
        // hiding the footer is what kept this surface unguarded.
        saving={wizardSubmitting}
        isDirty={wizardDirty}
        discardUnsavedTitle={t("settings.unsavedChanges")}
        discardUnsavedDescription={t("enrollments.wizard.discardDescription")}
        discardConfirmLabel={t("common.yes")}
        discardCancelLabel={t("common.cancel")}
      >
        <ErrorBoundary>
          <EnrollmentWizard
            initialDraft={copyDraft}
            onComplete={onCompleteWizard}
            onCancel={closeWizard}
            onDirtyChange={setWizardDirty}
            onSubmittingChange={setWizardSubmitting}
          />
        </ErrorBoundary>
      </FormModal>

      <EnrollmentsListConfirmDialogs
        pendingDeleteId={pendingDeleteId}
        onPendingDeleteChange={onPendingDeleteChange}
        onConfirmDelete={onConfirmDelete}
        bulkDeleteCount={bulkDeleteCount}
        bulkDeleteOpen={bulkDeleteOpen}
        onBulkDeleteOpenChange={onBulkDeleteOpenChange}
        bulkRestoreOpen={bulkRestoreOpen}
        onBulkRestoreOpenChange={onBulkRestoreOpenChange}
        onConfirmBulkDelete={onConfirmBulkDelete}
        onConfirmBulkRestore={onConfirmBulkRestore}
      />
    </>
  );
}
