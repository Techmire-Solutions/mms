import React from "react";
import { ModuleOverlayLoadingFallback } from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import { type Enrollment } from "../lib/enrollmentData";
import { useTranslation } from "@mms/fe-core/i18n";
import { useWorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { useStudentsByIds } from "../host/studentsCollection";
import type { ModuleColumnCustomizerProps } from "@mms/fe-core/components/ModuleColumnCustomizer";
import { useSessionsCollection } from "../host/sessionsCollection";
import {
  enrollmentPaymentBadgeConfig,
  enrollmentStatusBadgeConfig,
} from "../host/enrollmentStatusBadge";
import { useFinanceCurrency } from "../host/useCurrency";
import { useMessageComposerState } from "../host/useMessageComposerState.js";
import { EnrollmentsListContent } from "./EnrollmentsListContent";
import { EnrollmentsListFilters } from "./EnrollmentsListFilters";

const MessageComposer = React.lazy(() => import("../../tenant/host/TenantMessageComposer.js"));

const ALWAYS_COLUMN_VISIBLE = (_key: string): boolean => true;

export interface EnrollmentListProps {
  enrollments: Enrollment[];
  total: number;
  page: number;
  pageSize: number;
  search: string;
  statusFilter: string;
  sessionFilter: string;
  canWrite: boolean;
  canDelete?: boolean;
  canSelectEnrollments: boolean;
  showDeleted?: boolean;
  selectedIds: string[];
  allVisibleSelected: boolean;
  someVisibleSelected: boolean;
  onShowDeletedChange?: (showDeleted: boolean) => void;
  onSearchChange: (search: string) => void;
  onStatusFilterChange: (status: string) => void;
  onSessionFilterChange: (sessionId: string) => void;
  onClearFilters: () => void;
  onPageChange: (page: number) => void;
  onView: (enrollment: Enrollment) => void;
  onCopy?: (enrollment: Enrollment) => void;
  onCancel: (id: string) => void;
  onDelete?: (id: string) => void;
  onRestore?: (id: string) => void;
  onToggleSelectAll: (checked: boolean) => void;
  onToggleSelectedEnrollment: (id: string, checked: boolean) => void;
  isColumnVisible?: (key: string) => boolean;
  getColumnWidth?: (key: string) => number | undefined;
  onColumnResize?: (key: string, width: number) => void;
  columnCustomizer: ModuleColumnCustomizerProps;
}

/**
 * Renders a server-paginated, filterable table/list of enrollment records.
 */
export function EnrollmentsList({
  enrollments,
  total,
  page,
  pageSize,
  search,
  statusFilter,
  sessionFilter,
  canWrite,
  canDelete = false,
  canSelectEnrollments,
  showDeleted = false,
  selectedIds,
  allVisibleSelected,
  someVisibleSelected,
  onShowDeletedChange,
  onSearchChange,
  onStatusFilterChange,
  onSessionFilterChange,
  onClearFilters,
  onPageChange,
  onView,
  onCopy,
  onCancel,
  onDelete,
  onRestore,
  onToggleSelectAll,
  onToggleSelectedEnrollment,
  isColumnVisible,
  getColumnWidth,
  onColumnResize,
  columnCustomizer,
}: EnrollmentListProps): React.JSX.Element {
  const { t } = useTranslation();
  const { viewMode, setViewMode } = useWorkDirectoryViewMode();
  const { formatCurrency } = useFinanceCurrency();
  const { messagingTarget, openComposer, closeComposer } = useMessageComposerState();
  const sessions = useSessionsCollection();
  const { data: students = [] } = useStudentsByIds(
    enrollments.map((enrollment: any) => enrollment.studentId),
  );
  const columnVisible = isColumnVisible ?? ALWAYS_COLUMN_VISIBLE;

  const statusConfig = enrollmentStatusBadgeConfig(t);

  const paymentConfig = enrollmentPaymentBadgeConfig(t);

  return (
    <section className="space-y-4" aria-label={t("enrollments.list")}>
      <EnrollmentsListFilters
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        search={search}
        statusFilter={statusFilter}
        sessionFilter={sessionFilter}
        sessions={sessions}
        showDeleted={showDeleted}
        canDelete={canDelete}
        statusConfig={statusConfig}
        columnCustomizer={columnCustomizer}
        onSearchChange={onSearchChange}
        onStatusChange={onStatusFilterChange}
        onSessionChange={onSessionFilterChange}
        onClearFilters={onClearFilters}
        onShowDeletedChange={onShowDeletedChange}
      />

      <EnrollmentsListContent
        viewMode={viewMode}
        enrollments={enrollments}
        filteredCount={total}
        page={page}
        pageSize={pageSize}
        students={students}
        isColumnVisible={columnVisible}
        columnRegistry={columnCustomizer.columnRegistry ?? []}
        canSelectEnrollments={canSelectEnrollments}
        selectedIds={selectedIds}
        allVisibleSelected={allVisibleSelected}
        someVisibleSelected={someVisibleSelected}
        canWrite={canWrite}
        canDelete={canDelete}
        showDeleted={showDeleted}
        statusConfig={statusConfig}
        paymentConfig={paymentConfig}
        formatCurrency={formatCurrency}
        getColumnWidth={getColumnWidth}
        onColumnResize={onColumnResize}
        onPageChange={onPageChange}
        onView={onView}
        onCopy={onCopy}
        onCancel={onCancel}
        onDelete={onDelete}
        onRestore={onRestore}
        onToggleSelectAll={onToggleSelectAll}
        onToggleSelectedEnrollment={onToggleSelectedEnrollment}
        openComposer={openComposer}
      />

      {messagingTarget && (
        <React.Suspense fallback={<ModuleOverlayLoadingFallback />}>
          <MessageComposer
            channel={messagingTarget.channel}
            recipients={messagingTarget.recipients}
            onClose={closeComposer}
          />
        </React.Suspense>
      )}
    </section>
  );
}
