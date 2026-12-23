import type { BackgroundJobRecord } from "@mms/contracts";
import {
  patchBackgroundJobRow,
  patchBackgroundJobRowIfNotCancelled,
} from "../db/ports/backgroundJobsPort.js";
import { getWorkerBuildId } from "../lib/workerBuild.js";
import { rowToJobRecord } from "./backgroundJobService.js";

/**
 * Patches a background-job row inside its tenant transaction. Storage access goes
 * through `db/ports/backgroundJobsPort.ts` (`mms-structure-naming.mdc` §1).
 */
export async function patchJob(
  tenantId: string,
  _userId: string,
  jobId: string,
  patch: Omit<
    Partial<BackgroundJobRecord>,
    "completedAt" | "error" | "errors" | "progress" | "cancelRequestedAt"
  > & {
    completedAt?: string | null;
    error?: string | null;
    progress?: BackgroundJobRecord["progress"] | null;
    cancelRequestedAt?: string | null;
    errors?: Array<{ row: number; reason: string }> | null;
    deadLetteredAt?: Date | null;
  },
): Promise<BackgroundJobRecord> {
  if (!tenantId) throw new Error("Tenant context is required to patch background job");

  const updateValues: {
    status?: string;
    label?: string;
    progressCurrent?: number | null;
    progressTotal?: number | null;
    error?: string | null;
    errors?: Array<{ row: number; reason: string }> | null;
    hasDownload?: boolean;
    payload?: Record<string, unknown>;
    cancelRequestedAt?: Date | null;
    completedAt?: Date | null;
    deadLetteredAt?: Date | null;
    updatedAt: Date;
  } = {
    updatedAt: new Date(),
  };

  if (patch.status !== undefined) updateValues.status = patch.status;
  // Terminal jobs keep their counts/labels/errors; the row payload (CSV import rows = PII) is
  // dropped so it cannot linger in `background_jobs` until the user dismisses the job.
  if (patch.status === "completed" || patch.status === "failed" || patch.status === "cancelled")
    updateValues.payload = {};
  if (patch.label !== undefined) updateValues.label = patch.label;
  if (patch.progress === null) {
    updateValues.progressCurrent = null;
    updateValues.progressTotal = null;
  } else if (patch.progress !== undefined) {
    updateValues.progressCurrent = patch.progress.current;
    updateValues.progressTotal = patch.progress.total;
  }
  if (patch.error !== undefined) updateValues.error = patch.error;
  if (patch.errors !== undefined) updateValues.errors = patch.errors;
  if (patch.cancelRequestedAt !== undefined) {
    updateValues.cancelRequestedAt = patch.cancelRequestedAt
      ? new Date(patch.cancelRequestedAt)
      : null;
  }
  if (patch.hasDownload !== undefined) updateValues.hasDownload = patch.hasDownload;
  if (patch.completedAt !== undefined) {
    updateValues.completedAt = patch.completedAt ? new Date(patch.completedAt) : null;
  }
  if (patch.deadLetteredAt !== undefined) {
    updateValues.deadLetteredAt = patch.deadLetteredAt;
  }

  const updated = await patchBackgroundJobRow(tenantId, jobId, updateValues);

  if (!updated) {
    throw new Error(`Background job ${jobId} not found for tenant ${tenantId}`);
  }

  return rowToJobRecord(updated);
}

export interface BackgroundJobTerminalPatch {
  status: "completed" | "failed";
  label?: string;
  progress?: { current: number; total: number };
  error?: string | null;
  errors?: Array<{ row: number; reason: string }> | null;
  addedCount?: number;
  updatedCount?: number;
  hasDownload?: boolean;
}

/**
 * Completed/failed transition that yields to a pending cancellation. Returns null when the job
 * raced into another terminal state, so the caller must not publish a completion event.
 */
export async function finalizeBackgroundJobIfNotCancelled(
  tenantId: string,
  jobId: string,
  patch: BackgroundJobTerminalPatch,
): Promise<BackgroundJobRecord | null> {
  if (!tenantId) throw new Error("Tenant context is required to patch background job");
  const now = new Date();
  const updateValues: {
    status: string;
    updatedAt: Date;
    completedAt: Date;
    payload: Record<string, unknown>;
    label?: string;
    progressCurrent?: number;
    progressTotal?: number;
    error?: string | null;
    errors?: Array<{ row: number; reason: string }> | null;
    addedCount?: number;
    updatedCount?: number;
    hasDownload?: boolean;
  } = {
    status: patch.status,
    updatedAt: now,
    completedAt: now,
    // The request payload is dropped at completion; keep only which code finished the job.
    payload: { workerBuild: getWorkerBuildId() },
  };
  if (patch.label !== undefined) updateValues.label = patch.label;
  if (patch.progress !== undefined) {
    updateValues.progressCurrent = patch.progress.current;
    updateValues.progressTotal = patch.progress.total;
  }
  if (patch.error !== undefined) updateValues.error = patch.error;
  if (patch.errors !== undefined) updateValues.errors = patch.errors;
  if (patch.addedCount !== undefined) updateValues.addedCount = patch.addedCount;
  if (patch.updatedCount !== undefined) updateValues.updatedCount = patch.updatedCount;
  if (patch.hasDownload !== undefined) updateValues.hasDownload = patch.hasDownload;

  const updated = await patchBackgroundJobRowIfNotCancelled(tenantId, jobId, updateValues);
  return updated ? rowToJobRecord(updated) : null;
}
