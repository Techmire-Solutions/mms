/**
 * @file FacultyManagementTab.tsx
 * @description Model 6 Session Faculty Management tab (dynamic roles, faculty selector, active/inactive status).
 */
import React, { useState } from "react";
import { UserCheck, Plus } from "lucide-react";
import { Button } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { useTranslation } from "@mms/fe-core/i18n";
import { SessionFacultyCard } from "./faculty/SessionFacultyCard";
import { SessionFacultyFormModal } from "./faculty/SessionFacultyFormModal";
import { useFacultyManagementState } from "./faculty/useFacultyManagementState";
import type { FacultyManagementTabProps } from "./faculty/facultyManagementShared";

export type { FacultyManagementTabProps };

export function FacultyManagementTab({
  session,
  onUpdate,
  canWrite,
  canMutate,
}: FacultyManagementTabProps): React.JSX.Element {
  const { t } = useTranslation();
  // `SessionDetail` forwards both names; older callers only pass `canMutate`.
  const writable = canMutate ?? canWrite ?? false;
  const {
    modalOpen,
    setModalOpen,
    editingFaculty,
    facultyId,
    setFacultyId,
    role,
    setRole,
    customRole,
    setCustomRole,
    status,
    setStatus,
    saving,
    saveError,
    allFaculty,
    facultyLoading,
    handleOpenAdd,
    handleOpenEdit,
    handleDelete,
    handleSave,
  } = useFacultyManagementState(session, onUpdate);

  const facultyItems = session.faculty || [];
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const deleteTarget = facultyItems.find((item) => item.id === deleteTargetId);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t("sessions.faculty.title")}</h3>
          <p className="text-xs text-muted-foreground">{t("sessions.faculty.subtitle")}</p>
        </div>
        {writable && (
          <Button size="sm" onClick={handleOpenAdd} className="gap-1.5">
            <Plus className="h-4 w-4" />
            {t("sessions.faculty.add")}
          </Button>
        )}
      </div>

      {facultyItems.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title={t("sessions.faculty.emptyTitle")}
          description={t("sessions.faculty.emptyDescription")}
          action={
            writable ? (
              <Button size="sm" onClick={handleOpenAdd} className="gap-1.5">
                <Plus className="h-4 w-4" />
                {t("sessions.faculty.add")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {facultyItems.map((item) => (
            <SessionFacultyCard
              key={item.id}
              item={item}
              canMutate={writable}
              onEdit={handleOpenEdit}
              onDelete={(id) => setDeleteTargetId(id)}
            />
          ))}
        </div>
      )}

      <ConfirmAlertDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => !open && setDeleteTargetId(null)}
        title={t("sessions.faculty.removeTitle")}
        description={
          deleteTargetId
            ? t("sessions.faculty.removeConfirm", {
                name: deleteTarget?.facultyName || t("sessions.faculty.selectFaculty"),
                session: session.name,
              })
            : ""
        }
        confirmLabel={t("sessions.faculty.removeAction")}
        cancelLabel={t("common.cancel")}
        destructive
        onConfirm={async () => {
          if (deleteTargetId) await handleDelete(deleteTargetId);
          setDeleteTargetId(null);
        }}
      />

      <SessionFacultyFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingFaculty={editingFaculty}
        saving={saving}
        saveError={saveError}
        facultyId={facultyId}
        onFacultyIdChange={setFacultyId}
        role={role}
        onRoleChange={setRole}
        customRole={customRole}
        onCustomRoleChange={setCustomRole}
        status={status}
        onStatusChange={setStatus}
        allFaculty={allFaculty}
        facultyLoading={facultyLoading}
        onSave={handleSave}
      />
    </div>
  );
}
