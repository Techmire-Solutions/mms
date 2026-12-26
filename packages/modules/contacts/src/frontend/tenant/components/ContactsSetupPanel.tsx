import React, { useEffect } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { ModuleSetupSaveFooter } from "@mms/fe-core/components/ModuleSetupSaveFooter";
import { ContactsPreferencesSection } from "./ContactsPreferencesSection.js";
import { ContactsRequiredFieldsSection } from "./ContactsRequiredFieldsSection.js";
import { useContactsSetupPanelState } from "../hooks/useContactsSetupPanelState";
import { useContactsRequiredFieldsSetup } from "../hooks/useContactsRequiredFieldsSetup";
import { ModuleSetupContent } from "@mms/ui/app/ModuleSetupContent";

export interface ContactsSetupPanelProps {
  /** Reports Preferences / Required fields draft dirtiness to the Setup shell (leave-guard). */
  onPrefsDirtyChange?: (isDirty: boolean) => void;
}

export function ContactsSetupPanel({
  onPrefsDirtyChange,
}: ContactsSetupPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const {
    saved,
    prefs,
    isSaving: isSavingPrefs,
    isPrefsDirty,
    updatePreference,
    handleSave,
  } = useContactsSetupPanelState();
  const requiredFields = useContactsRequiredFieldsSetup();

  const isDirty = isPrefsDirty || requiredFields.isDirty;
  const isSaving = isSavingPrefs || requiredFields.saving;

  useEffect(() => {
    onPrefsDirtyChange?.(isDirty);
  }, [isDirty, onPrefsDirtyChange]);

  // Preferences and field rules are separate endpoints behind one Save button.
  const handleSaveAll = async (): Promise<void> => {
    if (isPrefsDirty) await handleSave();
    if (requiredFields.isDirty) await requiredFields.save();
  };

  const unsavedWarning = isDirty ? t("contacts.setup.unsavedWarning") : undefined;

  return (
    <ModuleSetupContent>
      <ContactsPreferencesSection
        prefs={prefs}
        isPrefsDirty={isPrefsDirty}
        onUpdatePreference={updatePreference}
        saving={isSaving}
        saved={saved}
      />

      <ContactsRequiredFieldsSection state={requiredFields} />

      <ModuleSetupSaveFooter
        dirty={isDirty}
        saving={isSaving}
        saved={saved && !isDirty}
        unsavedWarning={unsavedWarning}
        saveLabel={isSaving ? t("global.saving") : t("contacts.setup.saveAndApply")}
        savedLabel={t("contacts.form.saved")}
        onSave={handleSaveAll}
        footerClassName="sticky bottom-0 bg-background mt-0 pt-2 pb-2 justify-start border-border flex-wrap gap-3"
        buttonClassName="flex items-center gap-2 px-5 min-h-11 ms-0"
      />
    </ModuleSetupContent>
  );
}

export default ContactsSetupPanel;
