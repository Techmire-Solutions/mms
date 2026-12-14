import type { Dispatch, SetStateAction } from "react";
import type { Session } from "../lib/sessionsData";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { SESSIONS_MODULE_MANIFEST } from "@mms/contracts";
import { useModulePermissions } from "../host/usePermissions";
import {
  createSessionBulkDeleteHandler,
  createSessionBulkRestoreHandler,
  createSessionBulkStatusHandler,
  createSessionDeleteHandler,
  createSessionRestoreHandler,
  createSessionSaveHandler,
  createSessionUpdateHandler,
} from "./sessionsPageControllerActions";
import { useSessionTerm } from "./useSessionTerm";

export interface UseSessionsPageCrudActionsParams {
  t: TranslationFunction;
  editSession: Session | null;
  detailSession: Session | null;
  setDetailSession: (session: Session | null) => void;
  createSession: { mutateAsync: (session: Session) => Promise<Session> };
  updateSession: {
    mutateAsync: (payload: { id: string; session: Session }) => Promise<Session>;
  };
  deleteSession: {
    mutateAsync: (payload: { id: string; deletionReason?: string }) => Promise<void>;
  };
  restoreSession: { mutateAsync: (id: string) => Promise<void> };
  bulkDeleteSessions: {
    mutateAsync: (payload: {
      ids: string[];
      deletionReason?: string;
    }) => Promise<{ succeeded: number; failed: number }>;
  };
  bulkRestoreSessions: {
    mutateAsync: (ids: string[]) => Promise<{ succeeded: number; failed: number }>;
  };
  bulkUpdateSessionStatus: {
    mutateAsync: (payload: {
      ids: string[];
      status: string;
    }) => Promise<{ succeeded: number; failed: number }>;
  };
  selectedIds: string[];
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
}

export function useSessionsPageCrudActions(params: UseSessionsPageCrudActionsParams) {
  // Overriding the post-start edit lock needs `sessions.override_lock` plus a reason (audited).
  const { canOverrideLock } = useModulePermissions(SESSIONS_MODULE_MANIFEST);
  const sessionTerm = useSessionTerm();
  const deps = { ...params, sessionTerm };
  const handleSave = createSessionSaveHandler({ ...deps, canOverrideLock });
  const handleUpdate = createSessionUpdateHandler({ ...deps, canOverrideLock });
  const handleDelete = createSessionDeleteHandler(deps);
  const handleRestore = createSessionRestoreHandler(deps);
  const handleBulkDelete = createSessionBulkDeleteHandler(deps);
  const handleBulkRestore = createSessionBulkRestoreHandler(deps);
  const handleBulkStatusChange = createSessionBulkStatusHandler(deps);

  return {
    handleSave,
    handleUpdate,
    handleDelete,
    handleRestore,
    handleBulkDelete,
    handleBulkRestore,
    handleBulkStatusChange,
  };
}
