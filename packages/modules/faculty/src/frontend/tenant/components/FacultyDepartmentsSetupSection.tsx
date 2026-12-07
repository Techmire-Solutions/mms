import React, { useState } from "react";
import type { FacultyDepartmentEntity } from "@mms/contracts";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { ModuleTierMotion } from "@mms/ui/app/ModuleTierMotion";
import { FacultyDepartmentsTable } from "./FacultyDepartmentsTable";
import { FacultyDepartmentFormModal } from "./FacultyDepartmentFormModal";
import { useFacultyDepartmentsController } from "../hooks/useFacultyDepartmentsController";

/** Departments work surface — includes trash recovery toggle and restore actions. */
export function FacultyDepartmentsSetupSection({
  canWrite = true,
}: {
  canWrite?: boolean;
}): React.JSX.Element {
  const {
    t,
    departments,
    orderedDepartments,
    isLoading,
    isError,
    isPending,
    isSaving,
    showDeleted,
    setShowDeleted,
    saveDepartment,
    handleDelete,
    handleRestore,
    refetch,
  } = useFacultyDepartmentsController();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<FacultyDepartmentEntity | null>(null);
  const [deptToDelete, setDeptToDelete] = useState<FacultyDepartmentEntity | null>(null);

  const handleStartEdit = (dept: FacultyDepartmentEntity) => {
    if (!canWrite) return;
    setEditingDepartment(dept);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setEditingDepartment(null);
  };

  const handleConfirmDelete = async () => {
    if (!deptToDelete) return;
    const deleted = await handleDelete(deptToDelete);
    if (deleted && editingDepartment?.id === deptToDelete.id) handleCloseModal();
    setDeptToDelete(null);
  };

  const trashToggle = canWrite
    ? {
        canViewDeleted: true,
        viewingDeleted: showDeleted,
        onToggle: (viewing: boolean) => setShowDeleted(viewing),
        activeLabel: t("faculty.showActive"),
        deletedLabel: t("faculty.showDeleted"),
      }
    : undefined;

  return (
    <ErrorBoundary>
      <ModuleTierMotion tier="work-departments" className="space-y-5">
        {isError ? (
          <ErrorState
            title={t("faculty.setup.departmentsLoadFailed")}
            description={t("faculty.loadFailedHint")}
            onRetry={() => void refetch()}
          />
        ) : (
          <FacultyDepartmentsTable
            departments={orderedDepartments}
            editingDepartmentId={editingDepartment?.id}
            isPending={isPending}
            isLoading={isLoading}
            canWrite={canWrite}
            trashToggle={trashToggle}
            onEdit={handleStartEdit}
            onDelete={(d) => {
              if (!canWrite) return;
              setDeptToDelete(d);
            }}
            onRestore={handleRestore}
          />
        )}

        {canWrite ? (
          <FacultyDepartmentFormModal
            open={modalOpen}
            onClose={handleCloseModal}
            department={editingDepartment}
            existingDepartments={departments}
            isPending={isSaving}
            onSave={async (payload) => (await saveDepartment(payload)) !== null}
          />
        ) : null}

        <ConfirmAlertDialog
          open={Boolean(deptToDelete)}
          onOpenChange={(open) => !open && setDeptToDelete(null)}
          title={t("faculty.setup.deleteDepartment")}
          description={
            deptToDelete
              ? t("faculty.setup.deleteDepartmentConfirm", { name: deptToDelete.name })
              : ""
          }
          confirmLabel={t("common.delete")}
          cancelLabel={t("common.cancel")}
          destructive
          onConfirm={handleConfirmDelete}
        />
      </ModuleTierMotion>
    </ErrorBoundary>
  );
}
