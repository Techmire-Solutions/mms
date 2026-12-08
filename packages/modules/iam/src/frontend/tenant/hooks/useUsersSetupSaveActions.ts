import { useState } from "react";
import { type UsersSettings } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";

/**
 * Every preference the Setup panel can edit. Missing a key here silently disabled
 * Save for a draft that really differed.
 */
const PREF_KEYS = ["requireEmailVerification", "defaultViewLayout", "workspaceRoles"] as const;

/** Users Setup save + dirty detection (§7 await / dirty). */
export function useUsersSetupSaveActions({
  settings,
  settingsDraft,
  setSaved,
  saveSettingsAsync,
}: {
  settings: UsersSettings;
  settingsDraft: UsersSettings;
  setSaved: (value: boolean | ((curr: boolean) => boolean)) => void;
  saveSettingsAsync: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const guardSave = useSubmitGuard();

  const isPrefsDirty = (() => {
    return PREF_KEYS.some(
      (key) =>
        JSON.stringify(Reflect.get(settingsDraft, key)) !==
        JSON.stringify(Reflect.get(settings, key)),
    );
  })();

  const handleSave = async (): Promise<void> => {
    await guardSave(async () => {
      if (!isPrefsDirty || saving) return;
      setSaving(true);
      try {
        await saveSettingsAsync();
        notify.success(t("users.settingsSaved"), { description: t("users.settingsSavedDesc") });
        setSaved(true);
      } catch (error) {
        const status =
          typeof error === "object" && error !== null && "status" in error
            ? (error as { status?: unknown }).status
            : undefined;
        notify.error(status === 409 ? t("users.conflictModified") : t("errors.module.title"), {
          description:
            status === 409
              ? undefined
              : error instanceof Error
                ? error.message
                : t("errors.module.description"),
        });
      } finally {
        setSaving(false);
      }
    });
  };

  return {
    saving,
    isPrefsDirty,
    handleSave,
  };
}
