import type { BackgroundJobRecord } from "@mms/contracts";
import { logger } from "../lib/logger.js";
import { publishJobEvent } from "../worker/pubsub/jobPubSub.js";
import { getQueue, resolveQueueNameForJob } from "../worker/queues/index.js";
import { getUserBackgroundJob } from "./backgroundJobService.js";
import {
  markBackgroundJobCancelled,
  requestBackgroundJobCancellation,
} from "./backgroundJobCancellationService.js";

export type CancelUserBackgroundJobOutcome =
  "cancelled" | "requested" | "already_cancelled" | "terminal" | "not_found";

export interface CancelUserBackgroundJobResult {
  job: BackgroundJobRecord | null;
  outcome: CancelUserBackgroundJobOutcome;
  changed: boolean;
}

/** Removes a still-waiting BullMQ job; active jobs must be aborted cooperatively by the worker. */
async function tryRemoveQueuedJob(job: BackgroundJobRecord): Promise<boolean> {
  try {
    const queue = getQueue(resolveQueueNameForJob(job.moduleId, job.kind));
    const queued = await queue.getJob(job.id);
    if (!queued) return false;
    const state = await queued.getState();
    if (state !== "waiting" && state !== "delayed" && state !== "prioritized") return false;
    await queued.remove();
    return true;
  } catch (error) {
    logger.warn(
      { jobId: job.id, moduleId: job.moduleId, kind: job.kind, err: error },
      "Could not remove queued background job while cancelling",
    );
    return false;
  }
}

/**
 * Owner-scoped cancellation. A waiting job is removed from its queue and marked cancelled
 * immediately; a running job gets a cancellation request that the worker observes through its
 * abort signal and acknowledges with the terminal `cancelled` state.
 */
export async function cancelUserBackgroundJob(
  tenantId: string,
  userId: string,
  job: BackgroundJobRecord,
): Promise<CancelUserBackgroundJobResult> {
  let current = job;

  if (current.status === "cancelled") {
    return { job: current, outcome: "already_cancelled", changed: false };
  }
  if (current.status === "completed" || current.status === "failed") {
    return { job: current, outcome: "terminal", changed: false };
  }

  let changed = false;
  if (!current.cancelRequestedAt) {
    const requested = await requestBackgroundJobCancellation(tenantId, current.id);
    if (requested) {
      current = requested;
      changed = true;
    } else {
      const refreshed = await getUserBackgroundJob(userId, current.id, tenantId);
      if (!refreshed) return { job: null, outcome: "not_found", changed: false };
      current = refreshed;
      if (current.status === "cancelled") {
        return { job: current, outcome: "already_cancelled", changed: false };
      }
      if (current.status === "completed" || current.status === "failed") {
        return { job: current, outcome: "terminal", changed: false };
      }
    }
  }

  if (current.status === "pending" && (await tryRemoveQueuedJob(current))) {
    const cancelled = await markBackgroundJobCancelled(tenantId, current.id);
    if (cancelled) {
      await publishJobEvent({
        event: "job-cancelled",
        tenantId,
        userId,
        jobId: cancelled.id,
        moduleId: cancelled.moduleId,
        kind: cancelled.kind,
        label: cancelled.label,
        completedAt: cancelled.completedAt,
      });
      return { job: cancelled, outcome: "cancelled", changed: true };
    }
    const refreshed = await getUserBackgroundJob(userId, current.id, tenantId);
    if (!refreshed) return { job: null, outcome: "not_found", changed: false };
    return {
      job: refreshed,
      outcome: refreshed.status === "cancelled" ? "already_cancelled" : "terminal",
      changed,
    };
  }

  return { job: current, outcome: "requested", changed };
}
