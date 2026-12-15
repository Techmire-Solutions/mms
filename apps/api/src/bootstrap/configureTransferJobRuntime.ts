import { configureJobEnqueuer } from "@mms/be-core/jobs";
import { enqueueCsvExportJob } from "../lib/csvExportEnqueue.js";
import {
  BackgroundJobLimitError,
  enqueueBackgroundJob,
  getUserBackgroundJob,
  getUserBackgroundJobDigest,
  getUserBackgroundJobPayload,
  hasBackgroundJobRunner,
  QueueUnavailableError,
  retryFailedBackgroundJob,
} from "../services/backgroundJobWorkerService.js";

/**
 * Binds the kernel's shared CSV route/import runtime to the app's queue-backed
 * job services. Called once before routes register; every transfer module uses
 * the same implementation through this port.
 */
export function configureTransferJobRuntime(): void {
  configureJobEnqueuer({
    getUserJob: (userId, jobId, tenantId) => getUserBackgroundJob(userId, jobId, tenantId),
    getUserJobPayload: (userId, jobId, tenantId) =>
      getUserBackgroundJobPayload(userId, jobId, tenantId),
    getUserJobDigest: (userId, jobId, tenantId) =>
      getUserBackgroundJobDigest(userId, jobId, tenantId),
    enqueueJob: (tenant, userId, job, payload, payloadDigest) =>
      enqueueBackgroundJob(tenant, userId, job, payload, payloadDigest),
    enqueueCsvExport: (input) => enqueueCsvExportJob(input),
    retryFailedJob: (tenant, userId, job, payload) =>
      retryFailedBackgroundJob(tenant, userId, job, payload),
    hasRunner: (key) => hasBackgroundJobRunner(key),
    isQueueUnavailable: (error) => error instanceof QueueUnavailableError,
    isJobLimitError: (error) => error instanceof BackgroundJobLimitError,
  });
}
