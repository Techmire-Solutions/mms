import React, { useCallback, useRef } from "react";
import { MESSAGING_MODULE_MANIFEST, mergeMessageTemplates } from "@mms/contracts";
import { Plus } from "lucide-react";
import { Button } from "@mms/ui";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { ModuleTierMotion } from "@mms/ui/app/ModuleTierMotion";
import { SetupReadOnlyMessage } from "@mms/ui/app/SetupReadOnlyMessage";
import { SubTabBar } from "@mms/ui/app/SubTabBar";
import { useTranslation } from "@mms/fe-core/i18n";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { useModuleSetupSubTabs } from "@mms/fe-core/hooks/useModuleSetupSubTabs";
import { useMessageTemplates } from "../hooks/useMessaging";
import { useMessagingPageOptions } from "../hooks/useMessagingPageOptions";
import { useMessagingTemplateEditor } from "../hooks/useMessagingTemplateEditor";
import { MessagingSetupTemplateForm } from "./MessagingSetupTemplateForm";
import { MessagingTemplateList } from "./MessagingTemplateList";
import { MessagingSetupPreferences } from "./MessagingSetupPreferences";

export interface MessagingSetupTierProps {
  canWrite: boolean;
  canEditSetup: boolean;
  onDeleteRequest: (templateId: string) => void;
}

export const MessagingSetupTier = function MessagingSetupTier({
  canWrite,
  canEditSetup,
  onDeleteRequest,
}: MessagingSetupTierProps): React.JSX.Element {
  const { t } = useTranslation();
  const { templateCategorySelectOptions, channelSelectOptions, categoryBadgeConfig } =
    useMessagingPageOptions();
  const templatesQuery = useMessageTemplates();
  const editor = useMessagingTemplateEditor();
  const {
    formOpen,
    editingId,
    label,
    body,
    category,
    setCategory,
    channel,
    setChannel,
    errors,
    serverError,
    isFormDirty,
    saving,
    saveDisabled,
    resetForm,
    openCreate,
    handleLabelChange,
    handleBodyChange,
    syncBodyTokenErrorOnBlur,
    save,
    handleEdit,
    handleDuplicate,
    handleCopy,
  } = editor;

  const prefsDirtyRef = useRef(false);
  const handlePrefsDirtyChange = useCallback((isDirty: boolean): void => {
    prefsDirtyRef.current = isDirty;
  }, []);

  const subTabs = useModuleSetupSubTabs({
    initialKey: MESSAGING_MODULE_MANIFEST.setupSubTabs[0] || "templates",
    isDirty: (currentKey) => {
      if (currentKey === "preferences") return prefsDirtyRef.current;
      return isFormDirty;
    },
    onDiscard: (leavingKey) => {
      if (leavingKey === "preferences") {
        prefsDirtyRef.current = false;
        return;
      }
      resetForm();
    },
  });

  const setupTabs = MESSAGING_MODULE_MANIFEST.setupSubTabs.map((key) => ({
    key,
    label: key === "preferences" ? t("messaging.tabs.preferences") : t("messaging.tabs.templates"),
  }));
  const templates = mergeMessageTemplates(templatesQuery.templates);

  if (templatesQuery.isError) {
    return (
      <ErrorState
        title={t("messaging.loadFailed")}
        description={t("messaging.loadFailedHint")}
        onRetry={() => {
          void templatesQuery.refetch();
        }}
      />
    );
  }

  return (
    <ModuleTierMotion tier="setup">
      <ErrorBoundary>
        <div className="space-y-3">
          {/* Setup is split across two sub-tabs with different permissions: templates
              are messaging content (`canWrite`), preferences/integrations are setup
              (`canEditSetup`). Show the read-only notice whenever the active sub-tab
              cannot be edited by the current viewer. */}
          {(subTabs.sub === "preferences" && !canEditSetup) ||
          (subTabs.sub === "templates" && !canWrite) ? (
            <SetupReadOnlyMessage title={t("messaging.setup.readOnly")} />
          ) : null}
          {setupTabs.length > 1 && (
            <SubTabBar tabs={setupTabs} value={subTabs.sub} onChange={subTabs.handleSubTabChange} />
          )}
          {subTabs.sub === "templates" && (
            <div className="space-y-3">
              {canWrite ? (
                <div className="flex justify-end">
                  <Button type="button" className="min-h-11 gap-1.5" onClick={openCreate}>
                    <Plus className="h-4 w-4" aria-hidden />
                    {t("messaging.createPreset")}
                  </Button>
                </div>
              ) : null}
              <MessagingTemplateList
                templates={templates}
                canWrite={canWrite}
                categoryOptions={templateCategorySelectOptions}
                categoryBadgeConfig={categoryBadgeConfig}
                onCopy={(copyBody) => void handleCopy(copyBody)}
                onDuplicate={(template) => void handleDuplicate(template)}
                onEdit={handleEdit}
                onDeleteRequest={onDeleteRequest}
              />
              <MessagingSetupTemplateForm
                open={formOpen}
                editingId={editingId}
                label={label}
                body={body}
                category={category}
                channel={channel}
                templateCategorySelectOptions={templateCategorySelectOptions}
                channelSelectOptions={channelSelectOptions}
                errors={errors}
                error={serverError}
                saving={saving}
                saveDisabled={saveDisabled}
                isDirty={isFormDirty}
                onReset={resetForm}
                onSave={() => void save()}
                onLabelChange={handleLabelChange}
                onBodyChange={handleBodyChange}
                onBodyBlur={syncBodyTokenErrorOnBlur}
                onCategoryChange={setCategory}
                onChannelChange={setChannel}
              />
            </div>
          )}
          {subTabs.sub === "preferences" && (
            <MessagingSetupPreferences
              canWrite={canEditSetup}
              onDirtyChange={handlePrefsDirtyChange}
            />
          )}

          <ConfirmAlertDialog
            open={subTabs.discardConfirmOpen}
            onOpenChange={(open) => {
              if (!open) subTabs.clearPendingSubTab();
            }}
            title={t("settings.unsavedChanges")}
            description={
              subTabs.sub === "preferences"
                ? t("common.discardUnsavedDescription")
                : t("messaging.setup.discardUnsavedTemplateConfirm")
            }
            confirmLabel={t("common.yes")}
            cancelLabel={t("common.cancel")}
            destructive
            onConfirm={subTabs.handleConfirmDiscard}
          />
        </div>
      </ErrorBoundary>
    </ModuleTierMotion>
  );
};

export default MessagingSetupTier;
