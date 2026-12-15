import type { BackgroundJobRecord } from "@mms/contracts";
import {
  markBackgroundJobCancelledRow,
  requestBackgroundJobCancellationRow,
  rowToJobRecord,
  selectBackgroundJobCancellationState,
} from "../db/ports/backgroundJobsPort.js";

/** True when the owner requested cancellation or the job already moved to `cancelled`. */
export async function isBackgroundJobCancellationRequested(
  tenantId: string,
  jobId: string,
): Promise<boolean> {
  const state = await selectBackgroundJobCancellationState(tenantId, jobId);
  return state !== null && (state.status === "cancelled" || state.cancelRequestedAt !== null);
}

/** Conditionally records the request; null means the job was already terminal/requested. */
export async function requestBackgroundJobCancellation(
  tenantId: string,
  jobId: string,
): Promise<BackgroundJobRecord | null> {
  const updated = await requestBackgroundJobCancellationRow(tenantId, jobId, new Date());
  return updated ? rowToJobRecord(updated) : null;
}

/** Acknowledges cancellation on a live job; drops its payload like other terminal states. */
export async function markBackgroundJobCancelled(
  tenantId: string,
  jobId: string,
): Promise<BackgroundJobRecord | null> {
  const updated = await markBackgroundJobCancelledRow(tenantId, jobId, new Date());
  return updated ? rowToJobRecord(updated) : null;
}
