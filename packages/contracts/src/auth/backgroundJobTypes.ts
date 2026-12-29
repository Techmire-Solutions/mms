import { backgroundJobUpsertSchema } from "../schemas/backgroundJob.dto.js";
export { backgroundJobUpsertSchema };
/** Cross-module background job record. */
export type BackgroundJobStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export interface BackgroundJobRecord {
  id: string;
  moduleId: string;
  kind: string;
  status: BackgroundJobStatus;
  label: string;
  progress?: { current: number; total: number };
  error?: string;
  /** Row-level failures for import jobs; absent for jobs that do not report them. */
  errors?: Array<{ row: number; reason: string; kind?: "duplicate" }>;
  /** Import outcome: rows saved as new records. Absent for jobs that do not report it. */
  addedCount?: number;
  /** Import outcome: rows that matched and updated an existing record. */
  updatedCount?: number;
  /** When true, GET /api/background-jobs/:id/download serves a server-generated file. */
  hasDownload?: boolean;
  /** Set when the owner requested cancellation; the worker acknowledges it by moving to `cancelled`. */
  cancelRequestedAt?: string;
  /** Code version (commit) of the process that finished the job; absent when an older process ran it. */
  workerBuild?: string;
  createdAt: string;
  completedAt?: string;
}

/** REST API base endpoint route for managing background job states and downloads. */
export const BACKGROUND_JOBS_API_PATH = "/api/background-jobs" as const;

/** Maximum allowed active or retained background jobs per tenant user. */
export const BACKGROUND_JOBS_MAX_PER_USER = 50;

/** How long a generated file stays downloadable after its job completes. */
export const BACKGROUND_JOB_ARTIFACT_TTL_MS = 24 * 60 * 60 * 1000;

/** The job as it stands at `now`: `hasDownload` is withdrawn once its file has expired. */
export function withLiveDownload(
  job: BackgroundJobRecord,
  now: number = Date.now(),
): BackgroundJobRecord {
  if (!job.hasDownload || !job.completedAt) return job;
  const expired = Date.parse(job.completedAt) + BACKGROUND_JOB_ARTIFACT_TTL_MS <= now;
  return expired ? { ...job, hasDownload: false } : job;
}

/** WebSocket PubSub payload for background job events. */
export interface BackgroundJobEventMessage {
  event: "job-progress" | "job-completed" | "job-failed" | "job-cancelled";
  tenantId: string;
  userId?: string;
  jobId: string;
  moduleId?: string;
  kind?: string;
  label?: string;
  progress?: { current: number; total: number; percent: number };
  hasDownload?: boolean;
  error?: string;
  completedAt?: string;
}
