import { bindRequestAuditContext, bindRequestUserId, runWithTenant } from "../lib/tenantContext.js";
import { resolveBackgroundJobAccessContext } from "../lib/backgroundJobModuleAccess.js";
import { getBackgroundJobRunner, type BackgroundJobRunContext } from "@mms/be-core/jobs";

import { finalizeBackgroundJobIfNotCancelled, patchJob } from "./backgroundJobPatch.js";
import { markJobPermanentlyFailed } from "./backgroundJobTerminalState.js";
import { createJobDeadline, runWithJobDeadline } from "./backgroundJobDeadline.js";
import {
  isBackgroundJobCancellationRequested,
  markBackgroundJobCancelled,
} from "./backgroundJobCancellationService.js";
import { publishJobEvent } from "../worker/pubsub/jobPubSub.js";

export { markJobPermanentlyFailed };
export {
  registerBackgroundJobRunner,
  hasBackgroundJobRunner,
  type BackgroundJobRunner,
  type BackgroundJobRunContext,
} from "@mms/be-core/jobs";

const CANCELLATION_POLL_MS = 1_000;

export async function executeJob(
  tenant: string,
  userId: string,
  jobId: string,
  moduleId: string,
  kind: string,
  payload: unknown,
  signal?: AbortSignal,
  attemptInfo?: { attempt?: number; maxAttempts?: number },
): Promise<void> {
  if (signal?.aborted) {
    throw new Error(`Background job ${jobId} aborted before execution`);
  }

  const key = `${moduleId}:${kind}`;
  const runner = getBackgroundJobRunner(key);
  const cancelController = new AbortController();
  const combinedSignal = signal
    ? AbortSignal.any([signal, cancelController.signal])
    : cancelController.signal;
  const deadline = createJobDeadline(moduleId, kind, combinedSignal);

  let cancelDetected = false;
  let cancellationFinalizePromise: Promise<void> | null = null;

  const beginCancellation = (): void => {
    cancelDetected = true;
    if (!cancelController.signal.aborted) {
      cancelController.abort(new Error("Background job cancelled by user"));
    }
  };

  const finalizeCancellation = (): Promise<void> => {
    if (!cancellationFinalizePromise) {
      cancellationFinalizePromise = (async () => {
        const cancelled = await markBackgroundJobCancelled(tenant, jobId);
        if (!cancelled) return;
        await publishJobEvent({
          event: "job-cancelled",
          tenantId: tenant,
          userId,
          jobId,
          moduleId,
          kind,
          label: cancelled.label,
          completedAt: cancelled.completedAt,
        });
      })();
    }
    return cancellationFinalizePromise;
  };

  const cancellationRequested = (): Promise<boolean> =>
    isBackgroundJobCancellationRequested(tenant, jobId).catch(() => false);

  const runContext: BackgroundJobRunContext = {
    tenant,
    userId,
    jobId,
    signal: deadline.signal,
    attempt: attemptInfo?.attempt,
    maxAttempts: attemptInfo?.maxAttempts,
    updateProgress: async (current, total) => {
      await patchJob(tenant, userId, jobId, { progress: { current, total } });
      const percent = total > 0 ? Math.round((current / total) * 100) : 0;
      await publishJobEvent({
        event: "job-progress",
        tenantId: tenant,
        userId,
        jobId,
        moduleId,
        kind,
        progress: { current, total, percent },
      });
    },
    complete: async (patch) => {
      if (cancelDetected) {
        await finalizeCancellation();
        return;
      }
      const updated = await finalizeBackgroundJobIfNotCancelled(tenant, jobId, {
        status: "completed",
        label: patch?.label,
        progress: patch?.progress,
        errors: patch?.errors,
        addedCount: patch?.addedCount,
        updatedCount: patch?.updatedCount,
        hasDownload: patch?.hasDownload,
      });
      if (!updated) {
        if (cancelDetected || (await cancellationRequested())) {
          beginCancellation();
          await finalizeCancellation();
        }
        return;
      }
      await publishJobEvent({
        event: "job-completed",
        tenantId: tenant,
        userId,
        jobId,
        moduleId,
        kind,
        label: updated.label,
        hasDownload: updated.hasDownload,
        completedAt: updated.completedAt,
      });
    },
    fail: async (error) => {
      if (cancelDetected) {
        await finalizeCancellation();
        return;
      }
      const updated = await finalizeBackgroundJobIfNotCancelled(tenant, jobId, {
        status: "failed",
        error,
      });
      if (!updated) {
        if (cancelDetected || (await cancellationRequested())) {
          beginCancellation();
          await finalizeCancellation();
        }
        return;
      }
      await publishJobEvent({
        event: "job-failed",
        tenantId: tenant,
        userId,
        jobId,
        moduleId,
        kind,
        error,
        completedAt: updated.completedAt,
      });
    },
  };

  if (!runner) {
    await runContext.fail(`No runner registered for ${key}`);
    deadline.dispose();
    // A missing runner is an operator bug and must not look like a completed job: throwing
    // makes BullMQ retry, then dead-letter and surface the failure in logs/DLQ.
    throw new Error(`No background job runner registered for ${key}`);
  }

  // Permanent denial: fail without throwing so BullMQ does not retry.
  const access = await resolveBackgroundJobAccessContext(tenant, userId, moduleId, kind);
  if (access.denial) {
    await runContext.fail(`Module access denied (${access.denial})`);
    deadline.dispose();
    return;
  }
  // Re-scope data at execution: role + delete permission may have changed since enqueue.
  runContext.viewerRole = access.viewerRole;
  runContext.allowDeleted = access.allowDeleted;
  runContext.roleCatalog = access.roleCatalog;

  // A cancellation may arrive while the job is still queued; never start a cancelled runner.
  if (await cancellationRequested()) {
    beginCancellation();
    try {
      await finalizeCancellation();
    } finally {
      deadline.dispose();
    }
    return;
  }

  // Persist the transition out of `pending` before the runner starts. Retries
  // of a previous attempt also re-enter here after a stalled-job recovery.
  await patchJob(tenant, userId, jobId, { status: "running" });

  // Heartbeat: refresh updated_at while the runner is in flight so the startup
  // orphan-cleanup on other replicas can tell a live long-running job from one
  // whose worker actually died.
  const heartbeat = setInterval(() => {
    void patchJob(tenant, userId, jobId, {}).catch(() => {
      // A failed heartbeat must never fail the job itself.
    });
  }, 60_000);
  heartbeat.unref?.();

  let cancellationCheckInFlight = false;
  const cancellationPoll = setInterval(() => {
    if (cancelDetected || cancellationCheckInFlight) return;
    cancellationCheckInFlight = true;
    void cancellationRequested()
      .then((requested) => {
        if (requested) beginCancellation();
      })
      .finally(() => {
        cancellationCheckInFlight = false;
      });
  }, CANCELLATION_POLL_MS);
  cancellationPoll.unref?.();

  try {
    await runWithJobDeadline(deadline, () =>
      runWithTenant(tenant, async () => {
        // Audit rows / `app.current_user_id` must attribute the job to its initiator, not "system".
        bindRequestUserId(userId);
        // Propagate the enqueue-time W3C traceparent so execution-time audit rows keep the
        // initiating correlation_id instead of falling back to a random span.
        const correlationId = (payload as { correlationId?: string } | null)?.correlationId;
        if (correlationId) bindRequestAuditContext({ correlationId });
        await runner(payload, runContext);
      }),
    );
  } catch (error) {
    if (cancelDetected || (await cancellationRequested())) {
      beginCancellation();
      await finalizeCancellation();
      return;
    }
    // Deadline/shutdown aborts get a stable message; a real runner failure keeps its own.
    const message =
      deadline.reasonMessage() ??
      (error instanceof Error ? error.message : "Background job failed");
    await runContext.fail(message);
    // The fail callback may have lost a race to a cancellation request and handled it.
    if (cancelDetected) return;
    // Re-throw so BullMQ applies its retry/backoff policy and the DLQ handler
    // fires on the final attempt. Without this, BullMQ records the job as
    // "completed" even though the DB row says "failed", so retries never run.
    throw error;
  } finally {
    clearInterval(heartbeat);
    clearInterval(cancellationPoll);
    deadline.dispose();
  }
}

export {
  getUserBackgroundJob,
  getUserBackgroundJobDigest,
  getUserBackgroundJobPayload,
  BackgroundJobLimitError,
  countUserBackgroundJobs,
  findLiveBackgroundJobForEntity,
} from "./backgroundJobService.js";
export {
  QueueUnavailableError,
  enqueueBackgroundJob,
  retryFailedBackgroundJob,
  retryTerminalBackgroundJob,
} from "./backgroundJobEnqueue.js";
