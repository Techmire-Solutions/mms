import React, { Suspense } from "react";
import { UserCog } from "lucide-react";
import { ModulePageShell } from "@mms/fe-core/components/ModulePageShell";
import { ModuleTrashConfirmDialogs } from "@mms/fe-core/components/ModuleTrashConfirmDialogs";
import { ResponsiveAccordionTabs } from "@mms/fe-core/components/ResponsiveAccordionTabs";
import { UsersModalLayer } from "./components/UsersModalLayer";
import { UsersPageHeaderActions } from "./components/UsersPageHeaderActions";
import { UsersCsvImportDialog } from "./components/UsersCsvImportDialog";
import { UsersWorkTier } from "./components/UsersWorkTier";
import { UsersCommandMetrics } from "./components/UsersCommandMetrics";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { CardSkeleton } from "@mms/ui";
import { useUsersPageController } from "./hooks/useUsersPageController";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { useUnsavedChangesGuard } from "@mms/fe-core/hooks/useUnsavedChangesGuard";

const UsersReportsTier = React.lazy(() =>
  import("./host/ModuleReportsTier").then((m) => ({ default: m.ModuleReportsTier })),
);

const UsersSetupTier = React.lazy(() =>
  import("./components/UsersSetupTier").then((m) => ({
    default: m.UsersSetupTier,
  })),
);

/**
 * Users and roles — Work | Reports | Setup.
 */
export default function UsersPage(): React.JSX.Element {
  const controller = useUsersPageController();

  const [importOpen, setImportOpen] = React.useState(false);
  // A permission change while the dialog is open must close it: leaving it mounted
  // showed a form whose submit the API would reject.
  if (importOpen && !controller.canWrite) setImportOpen(false);
  // A Setup draft must not disappear because someone clicked Work or Reports:
  // the tier switch is intercepted with the same discard dialog its sub-tabs use.
  const [setupDirty, setSetupDirty] = React.useState(false);
  const [pendingTier, setPendingTier] = React.useState<string | null>(null);
  const discardSetupDrafts = React.useRef<() => void>(() => {});
  // Only a *rendered* Setup tier can hold a draft. When the tab resolves away from
  // Setup (permissions refetch, persisted tab, permission change) the tier unmounts
  // and its dirty flag must not linger as a phantom unload prompt.
  const setupMounted = controller.effectiveTab === "setup";
  // Derive rather than reset in an effect: a dirty flag reported by a tier that is
  // no longer rendered can never raise a phantom prompt.
  const [dirtyMount, setDirtyMount] = React.useState(false);
  if (setupMounted !== dirtyMount) {
    setDirtyMount(setupMounted);
    if (!setupMounted && setupDirty) setSetupDirty(false);
  }
  useUnsavedChangesGuard({
    isDirty: setupMounted && setupDirty,
    message: controller.t("settings.unsavedChanges"),
  });

  const handleTierChange = (next: string): void => {
    // Compare the *rendered* tier, not the persisted one: a stale `activeTab` of
    // "setup" that already resolved to Work must not trigger a discard prompt.
    if (setupMounted && next !== "setup" && setupDirty) {
      setPendingTier(next);
      return;
    }
    controller.setActiveTab(next);
  };

  return (
    <ModulePageShell
      seoTitle={`MMS - ${controller.t("page.users.title")}`}
      seoDescription={controller.t("page.users.subtitle")}
      headerIcon={UserCog}
      headerTitle={controller.t("page.users.title")}
      headerSubtitle={controller.t("page.users.subtitle")}
      headerActions={
        <UsersPageHeaderActions
          visible={controller.effectiveTab === "work" && controller.effectiveSubTab === "users"}
          canExport={controller.canExport}
          canWrite={controller.canWrite}
          canCreateUsers={controller.canCreateUsers}
          showDeleted={controller.showDeleted}
          onExportCSV={controller.handleExportCSV}
          isExporting={controller.isExporting}
          onOpenImport={() => setImportOpen(true)}
          onInviteUser={controller.onInviteUser}
          onAddUser={controller.onAddUser}
          t={controller.t}
        />
      }
      metricsStrip={
        <UsersCommandMetrics
          shown={controller.effectiveTab === "work" ? controller.shownCount : undefined}
        />
      }
    >
      <ResponsiveAccordionTabs
        tabs={controller.visibleTopTabs}
        activeTab={controller.effectiveTab}
        onTabChange={handleTierChange}
        hideWhenSingle
        panelIdPrefix="users-tab"
      >
        <ErrorBoundary>
          {controller.effectiveTab === "reports" && (
            <Suspense fallback={<CardSkeleton count={2} />}>
              <UsersReportsTier category="users" />
            </Suspense>
          )}
          {controller.effectiveTab === "setup" && (
            <Suspense fallback={<CardSkeleton count={2} />}>
              <UsersSetupTier
                tabs={controller.USERS_CONFIG_TABS}
                activeTab={controller.effectiveConfigTab}
                canEditSetup={controller.canEditSetup}
                onTabChange={controller.setConfigSubTab}
                onSetupDirtyChange={setSetupDirty}
                registerDiscardAll={discardSetupDrafts}
              />
            </Suspense>
          )}
          {controller.effectiveTab === "work" && (
            <div className="space-y-5">
              <UsersWorkTier {...controller.workTierProps} />
            </div>
          )}
        </ErrorBoundary>
      </ResponsiveAccordionTabs>

      <UsersModalLayer {...controller.modalLayerProps} />
      {controller.trashDialogProps ? (
        <ModuleTrashConfirmDialogs {...controller.trashDialogProps} />
      ) : null}
      <UsersCsvImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        canWrite={controller.canWrite}
      />
      <ConfirmAlertDialog
        open={pendingTier !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTier(null);
        }}
        title={controller.t("settings.unsavedChanges")}
        description={controller.t("users.setup.discardUnsavedPreferencesConfirm")}
        confirmLabel={controller.t("users.discardAndLeave")}
        cancelLabel={controller.t("common.cancel")}
        destructive
        onConfirm={() => {
          discardSetupDrafts.current();
          setSetupDirty(false);
          const next = pendingTier;
          setPendingTier(null);
          if (next) controller.setActiveTab(next);
        }}
      />
    </ModulePageShell>
  );
}
