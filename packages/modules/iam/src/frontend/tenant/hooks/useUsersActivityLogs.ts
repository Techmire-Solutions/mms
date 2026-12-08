import type { SystemUser } from "@mms/contracts";
import { extractActivityLogs, useActivityLogs, useUsersByIds } from "./useUsersApi";

export interface UseUsersActivityLogsOptions {
  enabled: boolean;
}

export function useUsersActivityLogs({ enabled }: UseUsersActivityLogsOptions) {
  const logsResult = useActivityLogs({ enabled });
  const logs = extractActivityLogs(logsResult.data);
  const activityUsersResult = useUsersByIds(
    logs.map((log) => log.userId),
    { enabled },
  );
  const activityUsers = (activityUsersResult.data ?? []) as SystemUser[];
  // ts-rest returns non-2xx as query *data*, so `isError` alone hides a 403
  // (missing `audit.view`) behind an empty table.
  const logsLoadFailed =
    logsResult.isError || (logsResult.data != null && logsResult.data.status !== 200);
  const isLogsLoading = logsResult.isLoading || activityUsersResult.isLoading;

  const refetchLogs = () => {
    void logsResult.refetch();
  };

  return {
    logs,
    activityUsers,
    logsLoadFailed,
    isLogsLoading,
    refetchLogs,
  };
}
