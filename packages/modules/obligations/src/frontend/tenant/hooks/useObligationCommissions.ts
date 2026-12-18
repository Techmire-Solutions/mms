import { useQueryClient } from "@tanstack/react-query";
import type { ObligationContactCommission } from "@mms/contracts";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { tsrClient } from "@mms/fe-core/api/tsRest";
import { contractBodyOrThrow } from "@mms/fe-core/api/contractError";
import { OBLIGATIONS_COMMISSIONS_QUERY_KEY } from "./obligationsQueryKeys";
import { invalidateObligationsQueries } from "./invalidateObligationsQueries";

/** Contact-wise commission rates (Setup → Commission), also read by the receipt entry form. */
export function useObligationCommissions(options?: { enabled?: boolean }): {
  commissions: ObligationContactCommission[];
  isPending: boolean;
  isError: boolean;
  refetch: () => void;
} {
  const { isAuthenticated } = useAuth();
  const query = tsrClient.obligationCommissions.listCommissions.useQuery({
    queryKey: OBLIGATIONS_COMMISSIONS_QUERY_KEY,
    enabled: isAuthenticated && (options?.enabled ?? true),
    staleTime: 30_000,
  });
  const body: unknown = query.data?.status === 200 ? query.data.body : null;
  const commissions = Array.isArray((body as { commissions?: unknown } | null)?.commissions)
    ? (body as { commissions: ObligationContactCommission[] }).commissions
    : [];
  return {
    commissions,
    isPending: query.isPending,
    isError: query.isError,
    refetch: () => void query.refetch(),
  };
}

/** Save (upsert) and remove commission rates; both resolve only once the server confirmed. */
export function useObligationCommissionMutations() {
  const queryClient = useQueryClient();
  const onSuccess = () => invalidateObligationsQueries(queryClient);
  const save = tsrClient.obligationCommissions.saveCommissions.useMutation({ onSuccess });
  const remove = tsrClient.obligationCommissions.deleteCommission.useMutation({ onSuccess });

  return {
    isSaving: save.isPending,
    isRemoving: remove.isPending,
    saveCommission: async (row: ObligationContactCommission) => {
      const res = await save.mutateAsync({ body: [row] });
      return contractBodyOrThrow(res, "Failed to save the commission rate");
    },
    removeCommission: async (id: string) => {
      const res = await remove.mutateAsync({ params: { id }, body: {} });
      return contractBodyOrThrow(res, "Failed to remove the commission rate");
    },
  };
}
