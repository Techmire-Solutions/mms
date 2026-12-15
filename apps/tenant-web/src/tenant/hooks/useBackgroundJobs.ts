import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BackgroundJobRecord } from "@mms/contracts";
import { cancelBackgroundJobRemote, fetchBackgroundJobs } from "@mms/fe-core/backgroundJobs/api";
import {
  BACKGROUND_JOBS_EVENT,
  clearFinishedBackgroundJobs,
  dismissBackgroundJob,
  getAllBackgroundJobs,
  mergeServerBackgroundJobs,
  upsertLocalBackgroundJob,
} from "@mms/fe-core/backgroundJobs";
import { useAuth } from "@mms/fe-core/auth/AuthContext";

/**
 * Background-job cache key carries the `auth` segment so `canPersistQuery` never
 * restores a previous session's job list from IndexedDB.
 */
export { BACKGROUND_JOBS_QUERY_KEY } from "@mms/fe-core/backgroundJobs";
import { BACKGROUND_JOBS_QUERY_KEY } from "@mms/fe-core/backgroundJobs";

let lastBackgroundJobsInvalidateAt = 0;

/**
 * Background jobs for the signed-in user: server list refreshed on store change
 * events (no ad-hoc polling), merged with the locally-tracked running jobs.
 */
export function useBackgroundJobs() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [localTick, setLocalTick] = useState(0);

  const { data: serverJobs = [] } = useQuery({
    queryKey: BACKGROUND_JOBS_QUERY_KEY,
    queryFn: ({ signal }) => fetchBackgroundJobs(signal),
    enabled: isAuthenticated,
    staleTime: 5_000,
  });

  useEffect(() => {
    const handler = () => {
      setLocalTick((n) => n + 1);
      // Coalesce simultaneous listeners (desktop + mobile TopBarActions) and never cancel in-flight fetches.
      const now = Date.now();
      if (now - lastBackgroundJobsInvalidateAt < 150) return;
      lastBackgroundJobsInvalidateAt = now;
      void queryClient.invalidateQueries(
        { queryKey: BACKGROUND_JOBS_QUERY_KEY },
        { cancelRefetch: false },
      );
    };
    window.addEventListener(BACKGROUND_JOBS_EVENT, handler);
    return () => window.removeEventListener(BACKGROUND_JOBS_EVENT, handler);
  }, [queryClient]);

  // `localTick` forces the local-store merge to re-evaluate on every change
  // event, mirroring the server list once it arrives.
  const jobs = (() => {
    const _tick = localTick;
    return mergeServerBackgroundJobs(serverJobs.length > 0 ? serverJobs : getAllBackgroundJobs());
  })();
  const activeJobs = jobs.filter((j) => j.status === "running" || j.status === "pending");

  const refresh = () => {
    setLocalTick((n) => n + 1);
    void queryClient.invalidateQueries(
      { queryKey: BACKGROUND_JOBS_QUERY_KEY },
      { cancelRefetch: false },
    );
  };

  const dismiss = async (id: string) => {
    queryClient.setQueryData<BackgroundJobRecord[]>(BACKGROUND_JOBS_QUERY_KEY, (prev) =>
      prev ? prev.filter((j) => j.id !== id) : prev,
    );
    await dismissBackgroundJob(id);
    void queryClient.invalidateQueries(
      { queryKey: BACKGROUND_JOBS_QUERY_KEY },
      { cancelRefetch: false },
    );
  };

  const cancel = async (id: string) => {
    const job = await cancelBackgroundJobRemote(id);
    upsertLocalBackgroundJob(job);
    queryClient.setQueryData<BackgroundJobRecord[]>(BACKGROUND_JOBS_QUERY_KEY, (prev) =>
      prev ? prev.map((stored) => (stored.id === id ? job : stored)) : prev,
    );
    void queryClient.invalidateQueries(
      { queryKey: BACKGROUND_JOBS_QUERY_KEY },
      { cancelRefetch: false },
    );
  };

  const clearFinished = async () => {
    queryClient.setQueryData<BackgroundJobRecord[]>(BACKGROUND_JOBS_QUERY_KEY, (prev) =>
      prev ? prev.filter((j) => j.status === "running" || j.status === "pending") : prev,
    );
    await clearFinishedBackgroundJobs();
    void queryClient.invalidateQueries(
      { queryKey: BACKGROUND_JOBS_QUERY_KEY },
      { cancelRefetch: false },
    );
  };

  return {
    jobs,
    activeJobs,
    activeCount: activeJobs.length,
    dismiss,
    cancel,
    clearFinished,
    refresh,
  };
}

export type { BackgroundJobRecord };
