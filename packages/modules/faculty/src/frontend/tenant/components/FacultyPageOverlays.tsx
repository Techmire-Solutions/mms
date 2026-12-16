import { CLASS_FACULTY_ROLE_LABEL_KEYS, getFacultyAssignedClasses } from "../lib/facultyAssignment";
import { useTranslation } from "@mms/fe-core/i18n";

import { lazy, Suspense, useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import { ModuleOverlayLoadingFallback } from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import { DetailDrawerOverlay } from "@mms/fe-core/components/DetailDrawerOverlay";
import { useSessions } from "../host/sessions";
import { useBranding } from "../hooks/useBranding";
import { FacultyPageConfirmDialogs } from "./FacultyPageConfirmDialogs";
import { FacultyCatalogCreateOverlays } from "./FacultyCatalogCreateOverlays";
import { FacultyCsvImportDialog } from "./FacultyCsvImportDialog";
import type { FacultyPageOverlaysProps } from "../hooks/facultyPageOverlaysTypes";
import React from "react";

const FacultyForm = lazy(() =>
  import("./FacultyForm").then((m) => ({
    default: m.FacultyForm,
  })),
);
const MessageComposer = lazy(() => import("../host/TenantMessageComposer.js"));
const FacultyDetail = lazy(() =>
  import("./FacultyDetail").then((m) => ({
    default: m.FacultyDetail,
  })),
);
const FacultyIdCardModal = lazy(() =>
  import("./FacultyIdCardModal").then((m) => ({
    default: m.FacultyIdCardModal,
  })),
);

export const FacultyPageOverlays = function FacultyPageOverlays({
  showForm,
  editFaculty,
  copyFacultyDraft,
  onCloseForm,
  onSave,
  viewFaculty,
  onCloseView,
  onEditFromDrawer,
  onRestoreFromDrawer,
  messagingTarget,
  onCloseComposer,
  openComposer,
  canWriteMessaging,
  canWrite,
  canDelete,
  bulkDeleteOpen,
  onBulkDeleteOpenChange,
  selectedCount,
  onConfirmBulkDelete,
  deleteTarget,
  onDeleteTargetOpenChange,
  onConfirmSingleDelete,
  bulkRestoreOpen,
  onBulkRestoreOpenChange,
  onConfirmBulkRestore,
  idCardFaculty = [],
  onCloseIdCards,
  onPrintIdCard,
  onFilterSubordinates,
  onFacultyPatched,
  createDepartmentOpen = false,
  onCloseCreateDepartment,
  createDesignationOpen = false,
  onCloseCreateDesignation,
  importEntity = null,
  onCloseImport,
}: FacultyPageOverlaysProps): React.JSX.Element {
  const configPending = false;
  const { t } = useTranslation();
  const branding = useBranding();
  const sessionsQuery = useSessions();
  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const effectiveEdit = editFaculty;
  const effectiveView = viewFaculty;
  const effectiveIdCards = idCardFaculty;

  const idCardItems = useMemo(() => {
    return effectiveIdCards.map((facultyMember) => {
      const assignedClasses = facultyMember.id
        ? getFacultyAssignedClasses(facultyMember.id, sessions)
        : [];

      return {
        faculty: facultyMember,
        assignedClasses: assignedClasses.map((cls) => {
          const roleLabel = cls.roleSystemKey
            ? t(CLASS_FACULTY_ROLE_LABEL_KEYS[cls.roleSystemKey])
            : (cls.roleName ?? "");
          const primaryLabel = cls.isPrimary
            ? ` · ${t("sessions.classes.faculty.primaryBadge")}`
            : "";
          return `${cls.className} (${cls.sessionName})${roleLabel ? ` — ${roleLabel}` : ""}${primaryLabel}`;
        }),
        qualification: facultyMember.qualification,
        emergencyPhone: facultyMember.phone ? String(facultyMember.phone) : undefined,
      };
    });
  }, [effectiveIdCards, sessions, t]);

  return (
    <>
      <Suspense fallback={<ModuleOverlayLoadingFallback size="xl" />}>
        <AnimatePresence>
          {showForm && canWrite && !configPending ? (
            <FacultyForm
              faculty={effectiveEdit ?? undefined}
              initialDraft={copyFacultyDraft ?? undefined}
              onClose={onCloseForm}
              onSave={onSave}
            />
          ) : null}
          {messagingTarget ? (
            <MessageComposer
              channel={messagingTarget.channel}
              recipients={messagingTarget.recipients}
              onClose={onCloseComposer}
            />
          ) : null}
        </AnimatePresence>
      </Suspense>

      <DetailDrawerOverlay>
        <AnimatePresence>
          {effectiveView && !configPending ? (
            <FacultyDetail
              faculty={effectiveView}
              canDelete={canDelete}
              onClose={onCloseView}
              onEdit={canWrite ? onEditFromDrawer : undefined}
              onRestore={onRestoreFromDrawer}
              onPrintIdCard={onPrintIdCard}
              openComposer={openComposer}
              canWriteMessaging={canWriteMessaging}
              onFilterSubordinates={onFilterSubordinates}
              onFacultyPatched={(patch) => onFacultyPatched?.(String(effectiveView.id), patch)}
            />
          ) : null}
        </AnimatePresence>
      </DetailDrawerOverlay>

      {effectiveIdCards.length > 0 && onCloseIdCards ? (
        <Suspense fallback={<ModuleOverlayLoadingFallback />}>
          <FacultyIdCardModal
            open={effectiveIdCards.length > 0}
            onClose={onCloseIdCards}
            items={idCardItems}
            madrasaName={branding.madrasaName || undefined}
          />
        </Suspense>
      ) : null}

      <FacultyPageConfirmDialogs
        bulkDeleteOpen={bulkDeleteOpen}
        onBulkDeleteOpenChange={onBulkDeleteOpenChange}
        selectedCount={selectedCount}
        onConfirmBulkDelete={onConfirmBulkDelete}
        deleteTarget={deleteTarget}
        onDeleteTargetOpenChange={onDeleteTargetOpenChange}
        onConfirmSingleDelete={onConfirmSingleDelete}
        bulkRestoreOpen={bulkRestoreOpen}
        onBulkRestoreOpenChange={onBulkRestoreOpenChange}
        onConfirmBulkRestore={onConfirmBulkRestore}
      />

      {onCloseCreateDepartment && onCloseCreateDesignation ? (
        <FacultyCatalogCreateOverlays
          createDepartmentOpen={createDepartmentOpen}
          onCloseDepartment={onCloseCreateDepartment}
          createDesignationOpen={createDesignationOpen}
          onCloseDesignation={onCloseCreateDesignation}
        />
      ) : null}

      {onCloseImport ? (
        <FacultyCsvImportDialog
          open={Boolean(importEntity)}
          entity={importEntity}
          onClose={onCloseImport}
          canWrite={canWrite}
        />
      ) : null}
    </>
  );
};

export type { FacultyPageOverlaysProps };
