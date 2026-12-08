import type React from "react";
import { Button } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";

export interface EditUserConflictAlertProps {
  onReload: () => void;
}

/**
 * Stale-write recovery for the edit modal.
 *
 * The old copy told the operator to "reload and try again" with no control that
 * could do it, and the modal re-sent the same stale version. This surfaces the
 * recovery action next to the message while keeping the draft.
 */
export function EditUserConflictAlert({ onReload }: EditUserConflictAlertProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="mb-4 flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-foreground">{t("users.staleWriteDesc", { action: "" })}</p>
      <Button type="button" variant="outline" size="sm" onClick={onReload}>
        {t("users.staleWriteReload")}
      </Button>
    </div>
  );
}
