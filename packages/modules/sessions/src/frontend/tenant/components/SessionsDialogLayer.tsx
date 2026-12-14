import React, { Suspense, lazy } from "react";
import { AnimatePresence } from "framer-motion";
import type { Session } from "../lib/sessionsData";
import { SessionsListConfirmDialogs } from "./SessionsListConfirmDialogs";
import { useSessionDetailState } from "../hooks/useSessions";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { Modal } from "@mms/fe-core/components/Modal";
import { Skeleton } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { useSessionTerm } from "../hooks/useSessionTerm";

const SessionDetail = lazy(() =>
  import("./SessionDetail").then((m) => ({
    default: m.SessionDetail,
  })),
);
const SessionForm = lazy(() =>
  import("./SessionForm").then((m) => ({
    default: m.SessionForm,
  })),
);
import { SessionsCsvImportDialog } from "./SessionsCsvImportDialog";
import { SessionLockOverrideDialog } from "./SessionLockOverrideDialog";

interface SessionsDialogLayerProps {
  showForm: boolean;
  editSession: Session | null;
  copySession?: Session | null;
  detailSession: Session | null;
  canDelete: boolean;
  canWrite?: boolean;
  importOpen?: boolean;
  onCloseImport?: () => void;
  pendingDeleteId: string | null;
  confirmBulkDeleteOpen: boolean;
  confirmBulkRestoreOpen: boolean;
  selectedCount: number;
  onCloseForm: () => void;
  onSave: (session: Session) => Promise<void>;
  onCloseDetail: () => void;
  onUpdate: (session: Session) => Promise<void>;
  onEdit: (session: Session) => void;
  onRestore: (sessionId: string) => void | Promise<void>;
  onPendingDeleteChange: (id: string | null) => void;
  onConfirmDelete: (reason?: string) => void;
  onBulkDeleteOpenChange: (open: boolean) => void;
  onConfirmBulkDelete: (reason?: string) => void;
  onBulkRestoreOpenChange: (open: boolean) => void;
  onConfirmBulkRestore: () => void;
}

/** Busy surface shown while a summary is being resolved into the full session record. */
function SessionEditingSkeleton({
  title,
  onClose,
  isError,
  onRetry,
}: {
  title: string;
  onClose: () => void;
  isError: boolean;
  onRetry: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Modal open onClose={onClose} title={title} size="lg" hideFooter>
      {isError ? (
        <ErrorState
          title={t("sessions.loadFailed")}
          description={t("sessions.loadFailedHint")}
          onRetry={onRetry}
        />
      ) : (
        <div className="space-y-3" aria-busy="true" role="status" aria-live="polite">
          <span className="sr-only">{t("common.loading")}</span>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </Modal>
  );
}

function SessionDetailSkeleton({
  summary,
  onClose,
  isError,
  onRetry,
}: {
  summary: Session;
  onClose: () => void;
  isError: boolean;
  onRetry: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const sessionTerm = useSessionTerm();
  return (
    <DetailDrawerShell
      onClose={onClose}
      title={summary.name}
      ariaLabel={t("sessions.detail.ariaLabel", { term: sessionTerm })}
      size="2xl"
    >
      {isError ? (
        <ErrorState
          title={t("sessions.loadFailed")}
          description={t("sessions.loadFailedHint")}
          onRetry={onRetry}
        />
      ) : (
        <div className="space-y-3 p-1" aria-busy="true" role="status" aria-live="polite">
          <span className="sr-only">{t("common.loading")}</span>
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      )}
    </DetailDrawerShell>
  );
}

function DialogFormErrorFallback({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Modal open onClose={onClose} title={t("errors.boundary.title")} size="lg" hideFooter>
      <ErrorState
        title={t("errors.boundary.title")}
        description={t("errors.boundary.description")}
        onRetry={() => window.location.reload()}
      />
    </Modal>
  );
}

function DialogDetailErrorFallback({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const sessionTerm = useSessionTerm();
  return (
    <DetailDrawerShell
      onClose={onClose}
      title={title}
      ariaLabel={t("sessions.detail.ariaLabel", { term: sessionTerm })}
      size="2xl"
    >
      <ErrorState
        title={t("errors.boundary.title")}
        description={t("errors.boundary.description")}
        onRetry={() => window.location.reload()}
      />
    </DetailDrawerShell>
  );
}

export function SessionsDialogLayer({
  showForm,
  editSession,
  copySession = null,
  detailSession,
  canDelete,
  pendingDeleteId,
  confirmBulkDeleteOpen,
  confirmBulkRestoreOpen,
  selectedCount,
  importOpen = false,
  onCloseImport,
  canWrite = false,
  onCloseForm,
  onSave,
  onCloseDetail,
  onUpdate,
  onEdit,
  onRestore,
  onPendingDeleteChange,
  onConfirmDelete,
  onBulkDeleteOpenChange,
  onConfirmBulkDelete,
  onBulkRestoreOpenChange,
  onConfirmBulkRestore,
}: SessionsDialogLayerProps): React.JSX.Element {
  const { t } = useTranslation();
  const sessionTerm = useSessionTerm();
  // List rows are summary-shaped; detail and edit must only render the full record. Loading/error
  // states stay visible so a slow fetch never looks like a dead click.
  const detailState = useSessionDetailState(detailSession);
  const editState = useSessionDetailState(editSession);
  const copyState = useSessionDetailState(copySession);
  const fullDetailSession = detailState.session;
  const fullEditSession = editState.session;
  const fullCopySession = copyState.session;
  const isCreating = showForm && !editSession && !copySession;
  const isEditing = showForm && Boolean(editSession);
  const isCopying = showForm && Boolean(copySession);
  const editResolved = Boolean(fullEditSession);
  const copyResolved = Boolean(fullCopySession);
  const copyDraft = fullCopySession
    ? {
        ...fullCopySession,
        id: undefined,
        updatedAt: undefined,
        status: "draft" as const,
      }
    : null;

  return (
    <>
      <AnimatePresence>
        {(isEditing && !editResolved) || (isCopying && !copyResolved) ? (
          <SessionEditingSkeleton
            title={
              isCopying
                ? t("sessions.form.addTitle", { term: sessionTerm })
                : t("sessions.form.editTitle", { term: sessionTerm })
            }
            onClose={onCloseForm}
            isError={isCopying ? copyState.isError : editState.isError}
            onRetry={isCopying ? copyState.refetch : editState.refetch}
          />
        ) : null}
        {isCreating || (isEditing && editResolved) || (isCopying && copyResolved) ? (
          <ErrorBoundary fallback={<DialogFormErrorFallback onClose={onCloseForm} />}>
            <Suspense
              fallback={
                <SessionEditingSkeleton
                  title={
                    isEditing
                      ? t("sessions.form.editTitle", { term: sessionTerm })
                      : t("sessions.form.addTitle", { term: sessionTerm })
                  }
                  onClose={onCloseForm}
                  isError={false}
                  onRetry={() => undefined}
                />
              }
            >
              <SessionForm
                open={showForm}
                session={fullEditSession}
                initialDraft={copyDraft}
                onClose={onCloseForm}
                onSave={onSave}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {detailSession && !fullDetailSession ? (
          <SessionDetailSkeleton
            summary={detailSession}
            onClose={onCloseDetail}
            isError={detailState.isError}
            onRetry={detailState.refetch}
          />
        ) : null}
        {fullDetailSession ? (
          <ErrorBoundary
            fallback={
              <DialogDetailErrorFallback title={fullDetailSession.name} onClose={onCloseDetail} />
            }
          >
            <Suspense
              fallback={
                <SessionDetailSkeleton
                  summary={fullDetailSession}
                  onClose={onCloseDetail}
                  isError={false}
                  onRetry={() => undefined}
                />
              }
            >
              <SessionDetail
                key={fullDetailSession.id}
                session={fullDetailSession}
                onClose={onCloseDetail}
                onUpdate={onUpdate}
                onEdit={onEdit}
                canDelete={canDelete}
                onRestore={onRestore}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
      </AnimatePresence>

      <SessionLockOverrideDialog />

      <SessionsListConfirmDialogs
        selectedCount={selectedCount}
        confirmBulkDeleteOpen={confirmBulkDeleteOpen}
        confirmBulkRestoreOpen={confirmBulkRestoreOpen}
        pendingDeleteId={pendingDeleteId}
        onBulkDeleteOpenChange={onBulkDeleteOpenChange}
        onBulkRestoreOpenChange={onBulkRestoreOpenChange}
        onPendingDeleteChange={onPendingDeleteChange}
        onConfirmBulkDelete={onConfirmBulkDelete}
        onConfirmBulkRestore={onConfirmBulkRestore}
        onConfirmDelete={onConfirmDelete}
      />

      {importOpen && onCloseImport ? (
        <SessionsCsvImportDialog open={importOpen} onClose={onCloseImport} canWrite={canWrite} />
      ) : null}
    </>
  );
}
