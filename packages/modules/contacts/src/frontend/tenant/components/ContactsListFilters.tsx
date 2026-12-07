import React from "react";
import type { ContactsQuickFilter } from "@mms/contracts";
import type { ContactsWorkViewMode } from "../lib/contactsWorkTierTypes";
import { ContactsFiltersMenuButton } from "./ContactsFiltersMenuButton.js";
import { useContactsToolbarModel } from "../hooks/useContactsToolbarModel";
import { CONTACTS_WORK_SEARCH_INPUT_ID } from "../hooks/useContactsKeyboardShortcuts";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";

export interface ContactsListFiltersProps {
  search: string;
  onSearchChange: (searchValue: string) => void;
  filterGender: string;
  onGenderChange: (gender: string) => void;
  quickFilter: ContactsQuickFilter;
  onQuickFilterChange: (preset: ContactsQuickFilter) => void;
  sortField: string;
  sortDir: "asc" | "desc";
  onSort: (field: string) => void;
  onSortDirChange: (dir: "asc" | "desc") => void;
  isSearching?: boolean;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  onClearFilters: () => void;
  viewingDeleted?: boolean;
  onShowDeletedChange?: (show: boolean) => void;
  canViewDeleted?: boolean;
  viewMode: ContactsWorkViewMode;
  onViewModeChange: (mode: ContactsWorkViewMode) => void;
  shownCount?: number;
  filterChips?: React.ReactNode;
}

export const ContactsListFilters = React.memo(function ContactsListFilters({
  search,
  onSearchChange,
  filterGender,
  onGenderChange,
  quickFilter,
  onQuickFilterChange,
  sortField,
  sortDir,
  onSort,
  onSortDirChange,
  isSearching = false,
  hasActiveFilters,
  activeFilterCount,
  onClearFilters,
  viewingDeleted = false,
  onShowDeletedChange,
  canViewDeleted = false,
  viewMode,
  onViewModeChange,
  shownCount,
  filterChips,
}: ContactsListFiltersProps): React.JSX.Element {
  const {
    t,
    genders,
    sortOptions,
    columnRegistry,
    updateUserColumnLayout,
    handleResetColumnLayout,
    columnCustomizerLabels,
  } = useContactsToolbarModel();

  return (
    <ModuleWorkToolbar
      shownCountLabel={
        shownCount != null ? t("contacts.shownCount", { count: shownCount }) : undefined
      }
      regionLabel={t("nav.contacts")}
      search={search}
      onSearchChange={onSearchChange}
      searchPlaceholder={t("contacts.searchPlaceholder")}
      searchId={CONTACTS_WORK_SEARCH_INPUT_ID}
      isSearching={isSearching}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
      clearFiltersLabel={t("contacts.clearFilters")}
      filterChips={filterChips}
      filterButton={
        <ContactsFiltersMenuButton
          activeFilterCount={activeFilterCount}
          quickFilter={quickFilter}
          onQuickFilterChange={onQuickFilterChange}
          filterGender={filterGender}
          genders={genders}
          onGenderChange={onGenderChange}
          sortField={sortField}
          sortDir={sortDir}
          sortOptions={sortOptions}
          onSort={onSort}
          onSortDirChange={onSortDirChange}
          t={t}
        />
      }
      trashToggle={
        canViewDeleted && onShowDeletedChange
          ? {
              canViewDeleted,
              viewingDeleted,
              onToggle: onShowDeletedChange,
              activeLabel: t("contacts.showActive"),
              deletedLabel: t("contacts.showDeleted"),
            }
          : undefined
      }
      viewModeToggle={{
        viewMode,
        onViewModeChange,
      }}
      columnCustomizer={{
        registry: columnRegistry,
        onUpdate: updateUserColumnLayout,
        onReset: handleResetColumnLayout,
        labels: columnCustomizerLabels,
      }}
    />
  );
});

export default ContactsListFilters;
