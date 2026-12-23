import { and, desc, eq, or, sql } from "drizzle-orm";
import { type TenantTransaction } from "@mms/db/context";
import { backgroundJobs } from "@mms/db/schema";
import { BACKGROUND_JOBS_MAX_PER_USER, type BackgroundJobRecord } from "@mms/contracts";

/**
 * Background-job row store. Extracted from `services/backgroundJobService.ts` so the
 * kernel service holds no Drizzle (`mms-structure-naming.mdc` §1). Functions take the
 * caller's transaction so the service keeps one atomic unit of work.
 */

/** Payload-free projection used by every list/read path. */
const jobColumns = {
  id: backgroundJobs.id,
  moduleId: backgroundJobs.moduleId,
  kind: backgroundJobs.kind,
  status: backgroundJobs.status,
  label: backgroundJobs.label,
  progressCurrent: backgroundJobs.progressCurrent,
  progressTotal: backgroundJobs.progressTotal,
  hasDownload: backgroundJobs.hasDownload,
  error: backgroundJobs.error,
  errors: backgroundJobs.errors,
  addedCount: backgroundJobs.addedCount,
  updatedCount: backgroundJobs.updatedCount,
  cancelRequestedAt: backgroundJobs.cancelRequestedAt,
  // Only the version stamp is read from the payload; the rest may hold request data.
  workerBuild: sql<string | null>`${backgroundJobs.payload} ->> 'workerBuild'`,
  completedAt: backgroundJobs.completedAt,
  createdAt: backgroundJobs.createdAt,
};

export async function listBackgroundJobRowsForUser(
  tx: TenantTransaction,
  tenantId: string,
  userId: string,
  effectiveUserId: string,
) {
  return tx
    .select(jobColumns)
    .from(backgroundJobs)
    .where(
      and(
        eq(backgroundJobs.tenantId, tenantId),
        or(eq(backgroundJobs.userId, userId), eq(backgroundJobs.userId, effectiveUserId)),
      ),
    )
    .orderBy(desc(backgroundJobs.createdAt))
    .limit(BACKGROUND_JOBS_MAX_PER_USER);
}

export async function selectBackgroundJobRow(
  tx: TenantTransaction,
  tenantId: string,
  jobId: string,
  userId: string,
  effectiveUserId: string,
) {
  const rows = await tx
    .select(jobColumns)
    .from(backgroundJobs)
    .where(
      and(
        eq(backgroundJobs.tenantId, tenantId),
        eq(backgroundJobs.id, jobId),
        or(eq(backgroundJobs.userId, userId), eq(backgroundJobs.userId, effectiveUserId)),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function selectBackgroundJobDigest(
  tx: TenantTransaction,
  tenantId: string,
  jobId: string,
  userId: string,
  effectiveUserId: string,
): Promise<string | null> {
  const rows = await tx
    .select({ payloadDigest: backgroundJobs.payloadDigest })
    .from(backgroundJobs)
    .where(
      and(
        eq(backgroundJobs.tenantId, tenantId),
        or(eq(backgroundJobs.userId, userId), eq(backgroundJobs.userId, effectiveUserId)),
        eq(backgroundJobs.id, jobId),
      ),
    )
    .limit(1);
  return rows[0]?.payloadDigest ?? null;
}

export async function selectBackgroundJobPayload(
  tx: TenantTransaction,
  tenantId: string,
  jobId: string,
  userId: string,
  effectiveUserId: string,
): Promise<Record<string, unknown> | null> {
  const rows = await tx
    .select({ payload: backgroundJobs.payload })
    .from(backgroundJobs)
    .where(
      and(
        eq(backgroundJobs.tenantId, tenantId),
        or(eq(backgroundJobs.userId, userId), eq(backgroundJobs.userId, effectiveUserId)),
        eq(backgroundJobs.id, jobId),
      ),
    )
    .limit(1);
  return (rows[0]?.payload as Record<string, unknown> | undefined) ?? null;
}

export async function upsertBackgroundJobRow(
  tx: TenantTransaction,
  values: typeof backgroundJobs.$inferInsert,
  job: BackgroundJobRecord,
): Promise<void> {
  await tx
    .insert(backgroundJobs)
    .values(values)
    .onConflictDoUpdate({
      target: backgroundJobs.id,
      set: {
        status: job.status,
        label: job.label,
        progressCurrent: job.progress?.current ?? null,
        progressTotal: job.progress?.total ?? null,
        hasDownload: job.hasDownload ?? false,
        error: job.error ?? null,
        completedAt: job.completedAt ? new Date(job.completedAt) : null,
        updatedAt: new Date(),
      },
    });
}

export async function insertBackgroundJobRow(
  tx: TenantTransaction,
  values: typeof backgroundJobs.$inferInsert,
): Promise<boolean> {
  const inserted = await tx
    .insert(backgroundJobs)
    .values(values)
    .onConflictDoNothing({ target: backgroundJobs.id })
    .returning({ id: backgroundJobs.id });
  return inserted.length > 0;
}

export async function dismissBackgroundJobRow(
  tx: TenantTransaction,
  tenantId: string,
  jobId: string,
  userId: string,
  effectiveUserId: string,
): Promise<string | null> {
  const deleted = await tx
    .delete(backgroundJobs)
    .where(
      and(
        eq(backgroundJobs.tenantId, tenantId),
        eq(backgroundJobs.id, jobId),
        or(eq(backgroundJobs.userId, userId), eq(backgroundJobs.userId, effectiveUserId)),
      ),
    )
    .returning({ id: backgroundJobs.id, userId: backgroundJobs.userId });
  return deleted[0]?.userId ?? null;
}
