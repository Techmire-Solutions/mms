import { useState, useEffect } from "react";
import { createCopyDraft } from "@mms/fe-core/forms";
import { usePersistedTabState } from "@mms/fe-core/lib/usePersistedTabState";
import { useModuleShortcuts } from "@mms/fe-core/lib/useModuleShortcuts";
import { OBLIGATIONS_WORK_SEARCH_INPUT_ID } from "../components/ObligationCollectionsListFilters";
import { useTranslation } from "@mms/fe-core/i18n";
import { useDirectoryTrashState } from "@mms/fe-core/lib/useDirectoryTrashState";
import { useFilteredModuleTierTabs } from "@mms/fe-core/lib/useModuleTierTabs";
import { useModulePermissions } from "../host/usePermissions";
import {
  OBLIGATIONS_MODULE_MANIFEST,
  resolveModuleTierTab,
  type AppTranslationKey,
  type ObligationCollection,
} from "@mms/contracts";
import {
  useObligationsTypesCollection,
  useObligationsMujtahidsCollection,
  useObligationsRepsCollection,
  useObligationsWakalaCollection,
  useObligationsDistributionsCollection,
  useObligationsCollections,
  useObligationsCollectionsCollection,
  useObligationsMutations,
} from "./useObligationsApi";
import { useObligationColumnLayout } from "./useObligationColumnLayout";
import { useWorkSelection } from "@mms/fe-core/hooks/useWorkSelection";
import { useMessageComposerState } from "../host/useMessageComposerState";
import { useObligationsPageActions } from "./useObligationsPageActions";

const SETUP_TAB_LABEL_KEYS: Record<
  (typeof OBLIGATIONS_MODULE_MANIFEST.setupSubTabs)[number],
  AppTranslationKey
> = {
  wakala: "obligations.wakala",
  catalogue: "obligations.setup.tabs.catalogue",
  commission: "obligations.setup.tabs.commission",
  debit_accounts: "obligations.setup.tabs.debitAccounts",
  numbering: "obligations.setup.tabs.numbering",
  invoice_template: "obligations.setup.tabs.invoiceTemplate",
};

export function useObligationsPageController() {
  const { t } = useTranslation();
  const {
    canWrite,
    canDelete,
    canReports: canViewReports,
    canViewSetup,
    canEditSetup,
  } = useModulePermissions(OBLIGATIONS_MODULE_MANIFEST);
  const PAGE_TABS = useFilteredModuleTierTabs({
    canViewSetup,
    canViewReports,
    workLabelKey: "nav.obligations",
  });
  const CONFIG_SUB_TABS = (() =>
    OBLIGATIONS_MODULE_MANIFEST.setupSubTabs.map((id: any) => ({
      id,
      label: t(SETUP_TAB_LABEL_KEYS[id as keyof typeof SETUP_TAB_LABEL_KEYS]),
    })))();
  const [activeTab, setActiveTab] = usePersistedTabState<string>("obligations_active_tab", "work");
  const [activeConfigTab, setActiveConfigTab] = useState("wakala");
  const [showDeleted, setShowDeleted] = useDirectoryTrashState();

  const collectionSelection = useWorkSelection<string>();
  const { clearSelection: clearCollectionSelection } = collectionSelection;
  useEffect(() => {
    clearCollectionSelection();
  }, [showDeleted, clearCollectionSelection]);

  const obligationTypes = useObligationsTypesCollection();
  const mujtahids = useObligationsMujtahidsCollection();
  const reps = useObligationsRepsCollection();
  const wakalaTypes = useObligationsWakalaCollection();
  const distributions = useObligationsDistributionsCollection();
  const collectionsResult = useObligationsCollections({ includeDeleted: showDeleted });
  const collections = useObligationsCollectionsCollection({ includeDeleted: showDeleted });

  const {
    replaceTypes,
    replaceMujtahids,
    replaceReps,
    replaceWakala,
    replaceDistributions,
    replaceWakalaAggregate,
    replaceCollections,
    deleteCollection,
    restoreCollection,
    bulkDeleteCollections,
    bulkRestoreCollections,
  } = useObligationsMutations();

  const [showForm, setShowForm] = useState(false);
  const [copyCollectionDraft, setCopyCollectionDraft] =
    useState<Partial<ObligationCollection> | null>(null);
  const [viewCollection, setViewCollection] = useState<ObligationCollection | null>(null);
  const [voucherCollection, setVoucherCollection] = useState<ObligationCollection | null>(null);
  const [reportedFilteredCount, setFilteredCount] = useState<number | null>(null);
  const columnLayout = useObligationColumnLayout();

  const { messagingTarget, openComposer, closeComposer, canWriteMessaging } =
    useMessageComposerState();

  const {
    handleMessageCollections,
    handleSaveCollection,
    handleDelete,
    handleRestore,
    handleBulkDelete,
    handleBulkRestore,
    runSetupSave,
  } = useObligationsPageActions({
    t,
    replaceCollections,
    deleteCollection,
    restoreCollection,
    bulkDeleteCollections,
    bulkRestoreCollections,
    clearCollectionSelection,
    setShowForm,
    openComposer,
    canWriteMessaging,
    refetchCollections: () => {
      void collectionsResult.refetch();
    },
  });

  // The collections list reports its own filtered count; until it does, fall back to the
  // full loaded collection.
  const filteredCount = reportedFilteredCount ?? collections.length;

  useModuleShortcuts({
    searchInputId: OBLIGATIONS_WORK_SEARCH_INPUT_ID,
    selectedCount: collectionSelection.selectedIds.length,
    hasActiveFilters: false,
    clearFilters: () => {},
    clearSelection: collectionSelection.clearSelection,
    canWrite,
    showDeleted,
    onCreate: () => {
      setCopyCollectionDraft(null);
      setActiveTab("work");
      setShowForm(true);
    },
    enabled: activeTab === "work",
  });

  const effectiveTab = resolveModuleTierTab(
    activeTab,
    PAGE_TABS.map((tab: any) => tab.id),
  );
  const effectiveConfigTab = CONFIG_SUB_TABS.find((tab: any) => tab.id === activeConfigTab)
    ? activeConfigTab
    : "wakala";
  const listLoadFailed = collectionsResult.isError;
  // Distinguishes "still fetching" from "no receipts yet": without it the Work tier renders an
  // empty table during the first load (frontend audit F5).
  const listLoading = collectionsResult.isLoading;

  const handleCopyCollection = (collection: ObligationCollection) => {
    setCopyCollectionDraft(
      createCopyDraft(collection, {
        omitKeys: ["receipt_no", "journal_entry_id", "status", "received_by"],
        overrides: { receipt_no: "" },
      }),
    );
    setShowForm(true);
  };

  return {
    t,
    canWrite,
    canDelete,
    canEditSetup,
    PAGE_TABS,
    CONFIG_SUB_TABS,
    activeTab,
    setActiveTab,
    effectiveTab,
    effectiveConfigTab,
    showDeleted,
    setShowDeleted,
    showForm,
    setShowForm,
    copyCollectionDraft,
    setCopyCollectionDraft,
    handleCopyCollection,
    viewCollection,
    setViewCollection,
    voucherCollection,
    setVoucherCollection,
    filteredCount,
    setFilteredCount,
    columnLayout,
    messagingTarget,
    closeComposer,
    canWriteMessaging,
    obligationTypes,
    mujtahids,
    reps,
    wakalaTypes,
    distributions,
    collections,
    listLoadFailed,
    listLoading,
    handleMessageCollections,
    handleSaveCollection,
    handleDelete,
    handleRestore,
    handleBulkDelete,
    handleBulkRestore,
    runSetupSave,
    replaceTypes,
    replaceMujtahids,
    replaceReps,
    replaceWakala,
    replaceDistributions,
    replaceWakalaAggregate,
    setActiveConfigTab,
    collectionSelection,
    refetchCollections: () => {
      void collectionsResult.refetch();
    },
  };
}
