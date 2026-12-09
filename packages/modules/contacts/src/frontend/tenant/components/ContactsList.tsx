import React from "react";
import { UserX } from "lucide-react";
import type { Contact } from "@mms/contracts";
import { ModuleWorkDirectoryEmpty } from "@mms/ui/app/ModuleWorkDirectoryEmpty";
import { ModuleWorkListStateShell } from "@mms/fe-core/components/ModuleWorkListStateShell";
import ContactsListDesktopTable from "./ContactsListDesktopTable.js";
import ContactsListCards from "./ContactsListCards.js";
import type { ContactsColumnConfig } from "../lib/contactTableTypes";
import type { ContactsWorkViewMode } from "../lib/contactsWorkTierTypes";
import { useTranslation } from "@mms/fe-core/i18n";
import { Button } from "@mms/ui";
import { UserPlus, Upload } from "lucide-react";

export interface ContactsListProps {
  isWorkError: boolean;
  isWorkLoading: boolean;
  isWorkFetching: boolean;
  onRetryWork: () => void;
  workContacts: Contact[];
  tableColumns: ContactsColumnConfig[];
  hasActiveFilters: boolean;
  viewingDeleted: boolean;
  canWrite: boolean;
  onClearFilters: () => void;
  onShowDeletedChange?: (show: boolean) => void;
  viewMode: ContactsWorkViewMode;
  commonDirectoryProps: React.ComponentProps<typeof ContactsListCards>;
  tableProps: React.ComponentProps<typeof ContactsListDesktopTable>;
  useServerWork: boolean;
  workPageData?: { page: number; total: number; limit: number; hasMore: boolean } | null;
  onPageChange: (page: number) => void;
  onCreate?: () => void;
  onImport?: () => void;
}

export const ContactsList = React.memo(function ContactsList({
  isWorkError,
  isWorkLoading,
  isWorkFetching,
  onRetryWork,
  workContacts,
  tableColumns,
  hasActiveFilters,
  viewingDeleted,
  canWrite,
  onClearFilters,
  onShowDeletedChange,
  viewMode,
  commonDirectoryProps,
  tableProps,
  useServerWork,
  workPageData,
  onPageChange,
  onCreate,
  onImport,
}: ContactsListProps): React.JSX.Element {
  const { t } = useTranslation();

  const emptyDescription = hasActiveFilters
    ? t("contacts.tryAdjustingFilters")
    : viewingDeleted
      ? t("contacts.emptyTrashHint")
      : canWrite
        ? t("contacts.clickAddContact")
        : t("contacts.emptyDirectoryReadOnly");

  return (
    <ModuleWorkListStateShell
      isError={isWorkError}
      isLoading={isWorkLoading}
      isFetching={isWorkFetching}
      onRetry={onRetryWork}
      errorTitle={t("contacts.loadFailed")}
      errorHint={t("contacts.loadFailedHint")}
      viewMode={viewMode}
      skeletonColumnCount={tableColumns.length}
      useServerWork={useServerWork}
      pageData={workPageData}
      onPageChange={onPageChange}
      i18nNamespace="contacts"
      // Gate on the server total, not the page slice: deleting the last row of a
      // page must keep the pager so the operator can step back instead of being
      // stranded on an out-of-range page.
      showPagination={Boolean(workPageData && workPageData.total > 0)}
      loadingLabel={t("common.loading")}
    >
      {workContacts.length === 0 ? (
        <ModuleWorkDirectoryEmpty
          icon={UserX}
          title={
            hasActiveFilters
              ? t("contacts.noContactsMatchFilters")
              : viewingDeleted
                ? t("contacts.noDeletedContacts")
                : t("contacts.noContactsYet")
          }
          description={emptyDescription}
          hasActiveFilters={hasActiveFilters}
          viewingDeleted={viewingDeleted}
          onClearFilters={onClearFilters}
          onShowActive={onShowDeletedChange ? () => onShowDeletedChange(false) : undefined}
          clearFiltersLabel={t("contacts.clearFilters")}
          showActiveLabel={t("contacts.showActive")}
          firstRunAction={
            canWrite && onCreate && !hasActiveFilters && !viewingDeleted ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  icon={UserPlus}
                  onClick={onCreate}
                  className="min-h-11 px-5 font-semibold"
                >
                  {t("contacts.addContact")}
                </Button>
                {onImport ? (
                  <Button
                    type="button"
                    variant="outline"
                    icon={Upload}
                    onClick={onImport}
                    className="min-h-11 px-4 font-medium"
                  >
                    {t("contacts.import")}
                  </Button>
                ) : null}
              </div>
            ) : undefined
          }
        />
      ) : viewMode === "cards" ? (
        <ContactsListCards {...commonDirectoryProps} />
      ) : (
        <div className="space-y-2">
          <ContactsListDesktopTable {...tableProps} />
        </div>
      )}
    </ModuleWorkListStateShell>
  );
});
