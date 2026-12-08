import type React from "react";
import { useTranslation } from "@mms/fe-core/i18n";

export interface EditUserSaveHintProps {
  canManageThisUser: boolean;
  hasContact: boolean;
  isLoadingContact: boolean;
}

/**
 * Explains why the primary Save action is disabled.
 *
 * A silently dead Save button reads as a broken form; the reason is always one of
 * these three states.
 */
export function EditUserSaveHint({
  canManageThisUser,
  hasContact,
  isLoadingContact,
}: EditUserSaveHintProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (canManageThisUser && hasContact && !isLoadingContact) return null;
  const message = !canManageThisUser
    ? t("users.roleChangeUnavailable")
    : !hasContact
      ? t("users.editDisabledNoContact")
      : t("users.editDisabledLoadingContact");
  return (
    <p className="mb-3 text-xs text-muted-foreground" role="status">
      {message}
    </p>
  );
}
