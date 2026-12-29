import { withLiveDownload, type BackgroundJobRecord } from "@mms/contracts";
import { getRequestTenant } from "../lib/tenantContext.js";
import { withTenant } from "@mms/db/context";
import { BackgroundJobLimitError } from "@mms/be-core/jobs";
import {
  CLEARABLE_BACKGROUND_JOB_STATUSES,
  clearFinishedUserBackgroundJobs,
  clearTenantBackgroundJobs,
  countBackgroundJobsForUser,
  dismissBackgroundJobRow,
  findLiveBackgroundJob,
  insertBackgroundJobRow,
  listBackgroundJobRowsForUser,
  resolveEffectiveTenantUserId,
  rowToJobRecord,
  selectBackgroundJobDigest,
  selectBackgroundJobPayload,
  selectBackgroundJobRow,
  upsertBackgroundJobRow,
} from "../db/ports/backgroundJobsPort.js";

export {
  CLEARABLE_BACKGROUND_JOB_STATUSES,
  BackgroundJobLimitError,
  clearFinishedUserBackgroundJobs,
  clearTenantBackgroundJobs,
  rowToJobRecord,
};

/**
 * Background-job lifecycle. Storage access goes through `db/ports/backgroundJobsPort.ts`;
 * the Drizzle queries live in `db/repositories/backgroundJob*Repository.ts`
 * (`mms-structure-naming.mdc` §1).
 */

/** Retained-job count for the caller (requests the tenant from ALS). */
export async function countUserBackgroundJobs(userId: string): Promise<number> {
  const tenantId = getRequestTenant();
  if (!tenantId) return 0;
  return countBackgroundJobsForUser(tenantId, userId);
}

/** A live (pending/running) job for one entity key — e.g. a marks import already running. */
export async function findLiveBackgroundJobForEntity(
  moduleId: string,
  kind: string,
  payloadKey: string,
  payloadValue: string,
): Promise<BackgroundJobRecord | null> {
  const tenantId = getRequestTenant();
  if (!tenantId) return null;
  return findLiveBackgroundJob(tenantId, moduleId, kind, payloadKey, payloadValue);
}

export async function listUserBackgroundJobs(userId: string): Promise<BackgroundJobRecord[]> {
  const tenantId = getRequestTenant();
  if (!tenantId) return [];

  return withTenant(tenantId, async (tx) => {
    const effectiveUserId = await resolveEffectiveTenantUserId(tx, tenantId, userId);
    const rows = await listBackgroundJobRowsForUser(tx, tenantId, userId, effectiveUserId);

    const validJobs: BackgroundJobRecord[] = [];
    for (const row of rows) {
      try {
        validJobs.push(withLiveDownload(rowToJobRecord(row)));
      } catch {
        /* skip corrupted row */
      }
    }
    return validJobs;
  });
}

export async function upsertUserBackgroundJob(
  userId: string,
  job: BackgroundJobRecord,
): Promise<BackgroundJobRecord> {
  const tenantId = getRequestTenant();
  if (!tenantId) throw new Error("Tenant context is required to upsert background job");

  const values = {
    id: job.id,
    tenantId,
    userId,
    moduleId: job.moduleId,
    kind: job.kind,
    status: job.status,
    label: job.label,
    payload: {},
    progressCurrent: job.progress?.current ?? null,
    progressTotal: job.progress?.total ?? null,
    artifactId: null,
    hasDownload: job.hasDownload ?? false,
    error: job.error ?? null,
    completedAt: job.completedAt ? new Date(job.completedAt) : null,
    updatedAt: new Date(),
  };

  await withTenant(tenantId, async (tx) => {
    const effectiveUserId = await resolveEffectiveTenantUserId(tx, tenantId, userId);
    values.userId = effectiveUserId;
    await upsertBackgroundJobRow(tx, values, job);
  });

  return job;
}

/**
 * Inserts the job row unless an identical id already exists (double-submit race).
 * Returns `false` when the row pre-existed, so the caller can return the winner's job.
 */
export async function createDatabaseBackgroundJob(
  tenantId: string,
  userId: string,
  job: BackgroundJobRecord,
  payload: unknown,
  payloadDigest?: string,
): Promise<boolean> {
  return withTenant(tenantId, async (tx) => {
    const effectiveUserId = await resolveEffectiveTenantUserId(tx, tenantId, userId);
    return insertBackgroundJobRow(tx, {
      id: job.id,
      tenantId,
      userId: effectiveUserId,
      moduleId: job.moduleId,
      kind: job.kind,
      status: job.status,
      label: job.label,
      payload: payload as Record<string, unknown>,
      payloadDigest: payloadDigest ?? null,
      progressCurrent: job.progress?.current ?? null,
      progressTotal: job.progress?.total ?? null,
      hasDownload: job.hasDownload ?? false,
      error: job.error ?? null,
      completedAt: job.completedAt ? new Date(job.completedAt) : null,
    });
  });
}

/**
 * Dismisses one job owned by the caller (or the caller's effective tenant
 * identity) and returns the owning user id so the route can delete the right
 * export artifact.
 */
export async function dismissUserBackgroundJob(
  userId: string,
  jobId: string,
): Promise<string | null> {
  const tenantId = getRequestTenant();
  if (!tenantId) throw new Error("Tenant context is required to dismiss background job");

  return withTenant(tenantId, async (tx) => {
    const effectiveUserId = await resolveEffectiveTenantUserId(tx, tenantId, userId);
    return dismissBackgroundJobRow(tx, tenantId, jobId, userId, effectiveUserId);
  });
}

/**
 * One job, scoped to its owner (or the owner's effective tenant identity).
 *
 * This used to ignore `userId`, so `GET /api/background-jobs/:id` and the artifact download served
 * any job in the tenant to any authenticated user who knew the id. Ownership is part of the read.
 */
export async function getUserBackgroundJob(
  userId: string,
  jobId: string,
  explicitTenantId?: string,
): Promise<BackgroundJobRecord | null> {
  const tenantId = explicitTenantId ?? getRequestTenant();
  if (!tenantId) return null;

  return withTenant(tenantId, async (tx) => {
    const effectiveUserId = await resolveEffectiveTenantUserId(tx, tenantId, userId);
    const row = await selectBackgroundJobRow(tx, tenantId, jobId, userId, effectiveUserId);
    if (!row) return null;
    try {
      return rowToJobRecord(row);
    } catch {
      return null;
    }
  });
}

/** Returns the non-PII request fingerprint stored on a user job. */
export async function getUserBackgroundJobDigest(
  userId: string,
  jobId: string,
  explicitTenantId?: string,
): Promise<string | null> {
  const tenantId = explicitTenantId ?? getRequestTenant();
  if (!tenantId) return null;

  return withTenant(tenantId, async (tx) => {
    const effectiveUserId = await resolveEffectiveTenantUserId(tx, tenantId, userId);
    return selectBackgroundJobDigest(tx, tenantId, jobId, userId, effectiveUserId);
  });
}

/** Returns the stored enqueue payload for an existing user job (idempotency body binding). */
export async function getUserBackgroundJobPayload(
  userId: string,
  jobId: string,
  explicitTenantId?: string,
): Promise<Record<string, unknown> | null> {
  const tenantId = explicitTenantId ?? getRequestTenant();
  if (!tenantId) return null;

  return withTenant(tenantId, async (tx) => {
    const effectiveUserId = await resolveEffectiveTenantUserId(tx, tenantId, userId);
    return selectBackgroundJobPayload(tx, tenantId, jobId, userId, effectiveUserId);
  });
}
