import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { resolveEnrollmentApiError } from "@mms/fe-core/forms/resolveEnrollmentApiError";
import type { useEnrollmentMutations } from "./useEnrollmentsApi";

export interface UseEnrollmentsBulkActionsParams {
  bulkDeleteEnrollments: ReturnType<typeof useEnrollmentMutations>["bulkDeleteEnrollments"];
  bulkRestoreEnrollments: ReturnType<typeof useEnrollmentMutations>["bulkRestoreEnrollments"];
  /** Ends every selected enrollment through the side-effecting bulk operation. */
  onBulkCancel: (ids: string[]) => void;
}

export function useEnrollmentsBulkActions({
  bulkDeleteEnrollments,
  bulkRestoreEnrollments,
  onBulkCancel,
}: UseEnrollmentsBulkActionsParams) {
  const { t } = useTranslation();

  const handleBulkDelete = (ids: string[], deletionReason?: string) => {
    bulkDeleteEnrollments.mutate(
      { ids, deletionReason },
      {
        onSuccess: (raw: unknown) => {
          const result = (raw ?? {}) as { succeeded?: number; failed?: number };
          notify.success(
            (result.failed ?? 0) > 0
              ? t("enrollments.toast.bulkPartial", {
                  succeeded: result.succeeded ?? 0,
                  failed: result.failed ?? 0,
                })
              : t("enrollments.toast.bulkDeleted", { count: result.succeeded ?? ids.length }),
          );
        },
        onError: (err: unknown) =>
          notify.error(t("enrollments.toast.saveFailed"), {
            description: resolveEnrollmentApiError(err, t),
          }),
      },
    );
  };

  const handleBulkRestore = (ids: string[]) => {
    bulkRestoreEnrollments.mutate(ids, {
      onSuccess: (raw: unknown) => {
        const result = (raw ?? {}) as { succeeded?: number; failed?: number };
        notify.success(
          (result.failed ?? 0) > 0
            ? t("enrollments.toast.bulkPartial", {
                succeeded: result.succeeded ?? 0,
                failed: result.failed ?? 0,
              })
            : t("enrollments.toast.bulkRestored", { count: result.succeeded ?? ids.length }),
        );
      },
      onError: (err: unknown) =>
        notify.error(t("enrollments.toast.saveFailed"), {
          description: resolveEnrollmentApiError(err, t),
        }),
    });
  };

  const handleBulkCancel = (ids: string[]) => {
    if (ids.length === 0) return;
    onBulkCancel(ids);
  };

  return {
    handleBulkDelete,
    handleBulkRestore,
    handleBulkCancel,
  };
}
