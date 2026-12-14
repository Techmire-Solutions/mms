import { BookOpen, Plus } from "lucide-react";
import type { ModuleColumnRegistryEntry } from "@mms/contracts";
import { Button } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { ModuleWorkListStateShell } from "@mms/fe-core/components/ModuleWorkListStateShell";
import { type StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionSortField } from "../lib/sessionPageTypes";
import { useSessionTerm } from "../hooks/useSessionTerm";
import type { Session } from "../lib/sessionsData";
import type { WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { SessionsBulkActionBar } from "./SessionsBulkActionBar";
import { SessionsListCards } from "./SessionsListCards";
import { SessionsListDesktopTable } from "./SessionsListDesktopTable";

interface SessionsWorkPageData {
  page: number;
  total: number;
  limit: number;
  hasMore: boolean;
}

interface SessionsWorkColumnLayout {
  getColumnWidth: (key: string) => number | undefined;
  setColumnWidth: (key: string, width: number) => void;
  columnRegistry: ModuleColumnRegistryEntry[];
}

interface SessionsWorkListProps {
  sessions: Session[];
  workPageData?: SessionsWorkPageData;
  isError: boolean;
  isWorkLoading: boolean;
  isWorkFetching: boolean;
  useServerWork: boolean;
  viewMode: WorkDirectoryViewMode;
  showDeleted: boolean;
  canWrite: boolean;
  canDelete: boolean;
  canSelectSessions: boolean;
  selectedIds: string[];
  allVisibleSelected: boolean;
  someVisibleSelected: boolean;
  isColumnVisible: (key: string) => boolean;
  sortField: SessionSortField;
  sortDir: "asc" | "desc";
  columnLayout: SessionsWorkColumnLayout;
  statusConfig: Record<string, StatusBadgeConfigItem>;
  typeConfig: Record<string, StatusBadgeConfigItem>;
  onRetry: () => void;
  onCreateSession: () => void;
  onOpenDetail: (session: Session) => void;
  onCopy?: (session: Session) => void;
  onSort: (field: SessionSortField) => void;
  onToggleSelectAll: (checked: boolean) => void;
  onToggleSelectedSession: (id: string, checked: boolean) => void;
  onRequestDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onRequestBulkDelete: () => void;
  onRequestBulkRestore: () => void;
  onBulkStatusChange?: (status: string) => void;
  statusPending?: boolean;
  onClearSelection: () => void;
  onPageChange: (page: number) => void;
  canExport?: boolean;
  onBulkExport?: () => void;
}

export function SessionsList({
  sessions,
  workPageData,
  isError,
  isWorkLoading,
  isWorkFetching,
  useServerWork,
  viewMode,
  showDeleted,
  canWrite,
  canDelete,
  canSelectSessions,
  selectedIds,
  allVisibleSelected,
  someVisibleSelected,
  isColumnVisible,
  sortField,
  sortDir,
  columnLayout,
  statusConfig,
  typeConfig,
  onRetry,
  onCreateSession,
  onOpenDetail,
  onCopy,
  onSort,
  onToggleSelectAll,
  onToggleSelectedSession,
  onRequestDelete,
  onRestore,
  onRequestBulkDelete,
  onRequestBulkRestore,
  onBulkStatusChange,
  statusPending = false,
  onClearSelection,
  onPageChange,
  canExport = false,
  onBulkExport,
}: SessionsWorkListProps) {
  const { t } = useTranslation();
  const sessionTerm = useSessionTerm();

  return (
    <>
      <SessionsBulkActionBar
        selectedCount={selectedIds.length}
        showDeleted={showDeleted}
        canWrite={canWrite}
        canDelete={canDelete}
        canExport={canExport}
        statusConfig={statusConfig}
        onBulkStatusChange={onBulkStatusChange}
        statusPending={statusPending}
        onRequestBulkDelete={onRequestBulkDelete}
        onRequestBulkRestore={onRequestBulkRestore}
        onClearSelection={onClearSelection}
        onBulkExport={onBulkExport}
      />

      <ModuleWorkListStateShell
        isError={isError}
        isLoading={isWorkLoading}
        isFetching={isWorkFetching}
        onRetry={onRetry}
        errorTitle={t("sessions.loadFailed")}
        errorHint={t("sessions.loadFailedHint")}
        viewMode={viewMode}
        skeletonColumnCount={viewMode === "table" ? 6 : 3}
        useServerWork={useServerWork}
        pageData={workPageData}
        onPageChange={onPageChange}
        i18nNamespace="sessions"
        showPagination={(workPageData?.total ?? 0) > 0}
        loadingLabel={t("common.loading")}
      >
        {sessions.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={showDeleted ? t("sessions.empty.trashTitle") : t("sessions.empty.title")}
            description={
              showDeleted ? t("sessions.empty.trashSubtitle") : t("sessions.empty.subtitle")
            }
            action={
              !showDeleted && canWrite ? (
                <Button variant="primary" icon={Plus} onClick={onCreateSession}>
                  {t("sessions.action.new", { term: sessionTerm })}
                </Button>
              ) : undefined
            }
          />
        ) : viewMode === "table" ? (
          <SessionsListDesktopTable
            sessions={sessions}
            showDeleted={showDeleted}
            canWrite={canWrite}
            canDelete={canDelete}
            canSelectSessions={canSelectSessions}
            selectedIds={selectedIds}
            allVisibleSelected={allVisibleSelected}
            someVisibleSelected={someVisibleSelected}
            isColumnVisible={isColumnVisible}
            sortField={sortField}
            sortDir={sortDir}
            columnLayout={columnLayout}
            statusConfig={statusConfig}
            typeConfig={typeConfig}
            onOpenDetail={onOpenDetail}
            onCopy={onCopy}
            onSort={onSort}
            onToggleSelectAll={onToggleSelectAll}
            onToggleSelectedSession={onToggleSelectedSession}
            onRequestDelete={onRequestDelete}
            onRestore={onRestore}
          />
        ) : (
          <SessionsListCards
            sessions={sessions}
            showDeleted={showDeleted}
            canWrite={canWrite}
            canDelete={canDelete}
            canSelectSessions={canSelectSessions}
            selectedIds={selectedIds}
            allVisibleSelected={allVisibleSelected}
            someVisibleSelected={someVisibleSelected}
            isColumnVisible={isColumnVisible}
            columnRegistry={columnLayout.columnRegistry}
            statusConfig={statusConfig}
            typeConfig={typeConfig}
            onOpenDetail={onOpenDetail}
            onCopy={onCopy}
            onRequestDelete={onRequestDelete}
            onRestore={onRestore}
            onToggleSelectAll={onToggleSelectAll}
            onToggleSelectedSession={onToggleSelectedSession}
          />
        )}
      </ModuleWorkListStateShell>
    </>
  );
}
