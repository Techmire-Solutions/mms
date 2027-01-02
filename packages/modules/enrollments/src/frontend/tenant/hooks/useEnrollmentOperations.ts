import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AppTranslationKey,
  EnrollmentReadmitBody,
  EnrollmentSuspendBody,
  EnrollmentTransferBody,
  EnrollmentWithdrawBody,
} from "@mms/contracts";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { isApiError } from "@mms/fe-core/api/errors";
import type { TranslationFunction } from "@mms/fe-core/i18n/types";
import { resolveEnrollmentApiError } from "@mms/fe-core/forms/resolveEnrollmentApiError";
import { notify } from "@mms/fe-core/notify";
import { useTranslation } from "@mms/fe-core/i18n";
import { useFinanceCurrency } from "../host/useCurrency";
import {
  enrollmentPlacementsQueryOptions,
  bulkEndEnrollmentMutationOptions,
  readmitEnrollmentMutationOptions,
  suspendEnrollmentMutationOptions,
  transferEnrollmentMutationOptions,
  withdrawEnrollmentMutationOptions,
} from "../host/enrollmentOperationsQueries";
import { invalidateEnrollmentImpacts } from "../host/enrollmentImpactInvalidation";
import {
  optimisticEndEnrollments,
  rollbackEnrollmentSnapshots,
  type OptimisticEndContext,
} from "./optimisticEnrollmentCache";

export function useEnrollmentPlacements(enrollmentId: string) {
  const { isAuthenticated } = useAuth();
  return useQuery(enrollmentPlacementsQueryOptions(enrollmentId, isAuthenticated));
}

const reason = (error: unknown, t: TranslationFunction) =>
  isApiError(error) && error.status >= 400 && error.status < 500
    ? resolveEnrollmentApiError(error, t)
    : undefined;

/** Transfer / withdraw with call-site toasts; each resolves true when the change was saved. */
export function useEnrollmentOperations() {
  const { t } = useTranslation();
  const { formatCurrency } = useFinanceCurrency();
  const queryClient = useQueryClient();
  const moved = (_res?: any) =>
    invalidateEnrollmentImpacts(queryClient, { placements: true, dashboard: true });
  const ended = (_res?: any) =>
    invalidateEnrollmentImpacts(queryClient, {
      placements: true,
      finance: true,
      admissions: true,
      dashboard: true,
    });
  const transferMutation = useMutation({
    ...transferEnrollmentMutationOptions(),
    onSuccess: moved as any,
  });
  const withdrawMutation = useMutation({
    ...withdrawEnrollmentMutationOptions(),
    onMutate: (vars: any) =>
      optimisticEndEnrollments(queryClient, [vars.id], vars.body.endAs ?? "withdrawn"),
    onError: (_error, _vars, context) =>
      rollbackEnrollmentSnapshots(queryClient, context as OptimisticEndContext | undefined),
    onSuccess: ended,
  });
  const readmitMutation = useMutation({ ...readmitEnrollmentMutationOptions(), onSuccess: moved });
  const suspendMutation = useMutation({ ...suspendEnrollmentMutationOptions(), onSuccess: moved });
  const bulkEndMutation = useMutation({
    ...bulkEndEnrollmentMutationOptions(),
    onMutate: (vars: any) =>
      optimisticEndEnrollments(queryClient, vars.ids, vars.endAs ?? "withdrawn"),
    onError: (_error, _vars, context) =>
      rollbackEnrollmentSnapshots(queryClient, context as OptimisticEndContext | undefined),
    onSuccess: ended,
  });

  const simple = async <B>(
    run: (input: { id: string; body: B }) => Promise<unknown>,
    id: string,
    body: B,
    keys: { ok: AppTranslationKey; failed: AppTranslationKey },
  ): Promise<boolean> => {
    try {
      await run({ id, body });
      notify.success(t(keys.ok));
      return true;
    } catch (error) {
      notify.error(t(keys.failed), { description: reason(error, t) });
      return false;
    }
  };
  const readmit = (id: string, body: EnrollmentReadmitBody) =>
    simple(readmitMutation.mutateAsync as any, id, body, {
      ok: "enrollments.ops.readmitted",
      failed: "enrollments.ops.readmitFailed",
    });
  const suspend = (id: string, body: EnrollmentSuspendBody) =>
    simple(suspendMutation.mutateAsync as any, id, body, {
      ok: "enrollments.ops.suspendedToast",
      failed: "enrollments.ops.suspendFailed",
    });

  const transfer = async (id: string, body: EnrollmentTransferBody): Promise<boolean> => {
    try {
      const moved = (await transferMutation.mutateAsync({ id, body } as any)) as any;
      notify.success(t("enrollments.ops.transferred"), {
        description: t("enrollments.ops.feeFromNextPeriod", {
          amount: formatCurrency(moved.finalFee),
        }),
      });
      return true;
    } catch (error) {
      notify.error(t("enrollments.ops.transferFailed"), { description: reason(error, t) });
      return false;
    }
  };

  const withdraw = async (id: string, body: EnrollmentWithdrawBody): Promise<boolean> => {
    try {
      const { billing } = (await withdrawMutation.mutateAsync({ id, body } as any)) as any;
      notify.success(t("enrollments.ops.withdrawnToast"), {
        description:
          billing.cancelled.length > 0
            ? t("enrollments.ops.invoicesCancelled", { count: billing.cancelled.length })
            : undefined,
      });
      if (billing.review.length > 0) {
        notify.warning(t("enrollments.ops.invoicesNeedReview", { count: billing.review.length }), {
          description: billing.review
            .map((invoice: any) => invoice.invoiceNumber ?? invoice.id)
            .join(", "),
        });
      }
      return true;
    } catch (error) {
      notify.error(t("enrollments.ops.withdrawFailed"), { description: reason(error, t) });
      return false;
    }
  };

  /**
   * Bulk cancellation. Each row goes through the same side-effecting end path as a single
   * withdrawal; partial success is reported per row instead of the previous N raw status
   * writes.
   */
  const bulkEnd = async (
    ids: string[],
    body: { reason: string; endAs?: "withdrawn" | "cancelled"; effectiveOn?: string },
  ) => {
    try {
      const result: any = await bulkEndMutation.mutateAsync({ ids, ...body } as any);
      if (result.failed > 0) {
        notify.warning(t("enrollments.ops.withdrawFailed"), {
          description: result.failures.map((failure: any) => failure.message).join("; "),
        });
      } else {
        notify.success(t("enrollments.toast.cancelled"));
      }
      return result;
    } catch (error) {
      notify.error(t("enrollments.ops.withdrawFailed"), { description: reason(error, t) });
      return null;
    }
  };

  return {
    transfer,
    withdraw,
    bulkEnd,
    readmit,
    suspend,
    isPending:
      transferMutation.isPending ||
      withdrawMutation.isPending ||
      bulkEndMutation.isPending ||
      readmitMutation.isPending ||
      suspendMutation.isPending,
  };
}
