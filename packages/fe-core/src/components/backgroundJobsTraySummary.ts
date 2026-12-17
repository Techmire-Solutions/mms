import type { BackgroundJobRecord } from "@mms/contracts";

export type BackgroundJobsBadgeTone = "default" | "destructive";

export interface BackgroundJobsTraySummary {
  /** Jobs still pending or running. */
  active: number;
  /** Completed jobs whose file can be downloaded from the tray. */
  downloads: number;
  /** Jobs that ended in failure. */
  failed: number;
  /** Number shown on the header trigger; 0 hides the badge. */
  badgeCount: number;
  badgeTone: BackgroundJobsBadgeTone;
}

/**
 * Counts for the header tray trigger. Running work wins the badge while it is in
 * flight; afterwards the badge shows how many finished files (and failures) sit in the tray.
 */
export function summarizeBackgroundJobs(
  jobs: readonly BackgroundJobRecord[],
): BackgroundJobsTraySummary {
  let active = 0;
  let downloads = 0;
  let failed = 0;
  for (const job of jobs) {
    if (job.status === "pending" || job.status === "running") active += 1;
    else if (job.status === "failed") failed += 1;
    else if (job.status === "completed" && job.hasDownload) downloads += 1;
  }
  const badgeCount = active > 0 ? active : downloads + failed;
  const badgeTone: BackgroundJobsBadgeTone = active === 0 && failed > 0 ? "destructive" : "default";
  return { active, downloads, failed, badgeCount, badgeTone };
}
