import type { BackgroundJobRecord } from "@mms/contracts";
import { apiJson } from "@mms/fe-core/api/client";
import { upsertLocalBackgroundJob } from "./store";
import { pollBackgroundJobUntilDone } from "./pollBackgroundJob";

/** 202 body of a job-enqueue endpoint. */
export interface BackgroundJobAcceptedResponse {
  job: BackgroundJobRecord;
  /** Rows the endpoint rejected before queueing (validation), with the reason per row. */
  rejected?: Array<{ row: number; reason: string }>;
}

/**
 * POST a background job endpoint, upsert locally, and poll while pending/running.
 *
 * `onProgress` receives each polled job state, so long-running callers can show live
 * progress instead of an opaque spinner.
 */
export async function startServerBackgroundJob(options: {
  path: string;
  body?: Record<string, unknown>;
  onProgress?: (job: BackgroundJobRecord) => void;
  /** Receives the enqueue response, e.g. to keep rows rejected before the job was queued. */
  onAccepted?: (response: BackgroundJobAcceptedResponse) => void;
}): Promise<BackgroundJobRecord> {
  const jobResponse = await apiJson<BackgroundJobAcceptedResponse>(options.path, {
    method: "POST",
    body: JSON.stringify(options.body ?? {}),
  });
  options.onAccepted?.(jobResponse);
  upsertLocalBackgroundJob(jobResponse.job);

  if (jobResponse.job.status === "running" || jobResponse.job.status === "pending") {
    return pollBackgroundJobUntilDone(jobResponse.job.id, {
      onUpdate: options.onProgress,
    });
  }
  return jobResponse.job;
}
