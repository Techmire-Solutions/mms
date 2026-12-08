import type { ModuleColumnRegistryEntry, SystemUser, UsersListPageResult } from "@mms/contracts";
import type { ModuleColumnCustomizerLabels } from "@mms/fe-core/components/ModuleColumnCustomizer";
import type { UsersSortField } from "./useUsersDirectoryFilters";

export interface UsersListProps {
  users: SystemUser[];
  workPageData?: UsersListPageResult;
  listPage: number;
  onPageChange: (page: number) => void;
  search: string;
  roleFilter: string;
  statusFilter: string;
  /** Server sort, mirrored by the table headers. */
  sortField: UsersSortField;
  sortDir: "asc" | "desc";
  onSort: (field: UsersSortField) => void;
  onSortDirectionChange: (direction: "asc" | "desc") => void;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  onSearchChange: (value: string) => void;
  onRoleFilterChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  onView: (user: SystemUser) => void;
  onEdit: (user: SystemUser) => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onBulkDelete: (ids: string[]) => void;
  onBulkRestore: (ids: string[]) => void;
  onResetPassword: (user: SystemUser) => void;
  onAddUser: () => void;
  onInviteUser?: () => void;
  onMessage?: (channel: "sms" | "whatsapp" | "email", users: SystemUser[]) => void;
  canWrite?: boolean;
  canDelete?: boolean;
  showDeleted?: boolean;
  onToggleDeleted?: (next: boolean) => void;
  isLoading?: boolean;
  isError?: boolean;
  isFetching?: boolean;
  onRetry?: () => void;
  getColumnWidth?: (key: string) => number | undefined;
  onColumnResize?: (key: string, width: number) => void;
  isColumnVisible?: (key: string) => boolean;
  columnRegistry?: ModuleColumnRegistryEntry[];
  updateUserColumnLayout?: (columnRegistry: ModuleColumnRegistryEntry[]) => void;
  onResetLayout?: () => void;
  customizerLabels?: ModuleColumnCustomizerLabels;
}
