import type { ModuleExportFileFormat } from "@mms/fe-core/lib/useExportFormatOptions";
import type { Student, StudentsListPageResult, StudentsQuickFilter } from "@mms/contracts";
import type { WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import type { useStudentColumnLayout } from "../hooks/useStudentColumnLayout";
import type { StudentsListContentSortField } from "./studentsListTypes";
import type { StudentsSelectionTargets } from "../hooks/studentsSelectionTargets";
import type { StudentsWorkOverlayInteractions } from "../hooks/studentsPageOverlaysTypes";

export interface StudentsWorkTierProps {
  studentSearch: string;
  studentFilterStatus: string[];
  studentFilterGender: string;
  quickFilter: StudentsQuickFilter;
  onQuickFilterChange: (preset: string) => void;
  studentStatusOptions: readonly string[];
  genderFilters: string[];
  viewingDeleted: boolean;
  canWrite: boolean;
  canDelete: boolean;
  canExport: boolean;
  isStatusEnabled?: boolean;
  isGenderEnabled?: boolean;
  bulkActions: readonly string[];
  hasActiveFilters: boolean;
  activeFilterCount: number;
  workStudents: Student[];
  workPageData: StudentsListPageResult | undefined;
  isWorkPageLoading: boolean;
  isWorkPageError: boolean;
  isWorkPageFetching: boolean;
  useServerWork: boolean;
  viewMode: WorkDirectoryViewMode;
  onViewModeChange: (mode: WorkDirectoryViewMode) => void;
  columnLayout: ReturnType<typeof useStudentColumnLayout>;
  onSearchChange: (value: string) => void;
  onToggleStatus: (status: string) => void;
  onGenderChange: (value: string) => void;
  onToggleDeleted: () => void;
  onClearFilters: () => void;
  selectedIds: string[];
  selectedTargets: StudentsSelectionTargets;
  allSelected: boolean;
  someSelected: boolean;
  onSelectOne: (id: string) => void;
  onSelectAll: (pageIds: string[]) => void;
  onClearSelection: () => void;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onEdit: (student: Student) => void;
  onCopy?: (student: Student) => void;
  onRestore: (studentId: string) => void | Promise<void>;
  onBulkStatusChange: (
    studentIds: string[],
    status: string,
  ) => void | Promise<{ succeeded: number; failed: number }>;
  onBulkEnroll?: (
    payload: import("@mms/contracts").StudentsBulkEnrollPlacement,
  ) => void | Promise<void | boolean>;
  bulkEnrollPending?: boolean;
  onBulkPrintIdCards?: () => void;
  onBulkExport: (format?: ModuleExportFileFormat) => void | Promise<void>;
  /** Disables the bulk status action while the status mutation is pending. */
  bulkStatusPending?: boolean;
  sortField: StudentsListContentSortField | null;
  sortDir: "asc" | "desc";
  onServerSort: (field: StudentsListContentSortField | null) => void;
  workOverlays: StudentsWorkOverlayInteractions;
}
