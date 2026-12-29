import { and, eq, inArray, isNull } from "drizzle-orm";
import { withTenant } from "@mms/db/context";
import { backgroundJobs } from "@mms/db/schema";

/**
 * Background-job patch adapter. Extracted from `services/backgroundJobPatch.ts` so the
 * kernel service never imports Drizzle (`mms-structure-naming.mdc` §1).
 */

type BackgroundJobUpdate = Partial<typeof backgroundJobs.$inferInsert>;

/** Updates one tenant-scoped job row; returns the raw row or null when it does not exist. */
export async function patchBackgroundJobRow(
  tenantId: string,
  jobId: string,
  values: BackgroundJobUpdate,
): Promise<typeof backgroundJobs.$inferSelect | null> {
  return withTenant(tenantId, async (tx) => {
    const [updated] = await tx
      .update(backgroundJobs)
      .set(values)
      .where(and(eq(backgroundJobs.tenantId, tenantId), eq(backgroundJobs.id, jobId)))
      .returning();
    return updated ?? null;
  });
}

/** Marks jobs as having no file to download (their export artifact was removed). */
export async function clearBackgroundJobDownloads(
  tenantId: string,
  jobIds: string[],
): Promise<void> {
  if (jobIds.length === 0) return;
  await withTenant(tenantId, async (tx) => {
    await tx
      .update(backgroundJobs)
      .set({ hasDownload: false })
      .where(
        and(
          eq(backgroundJobs.tenantId, tenantId),
          inArray(backgroundJobs.id, jobIds),
          eq(backgroundJobs.hasDownload, true),
        ),
      );
  });
}

/**
 * Terminal write that loses to a cancellation request: the job may only complete/fail while
 * no cancellation is pending. Returning null lets the worker acknowledge cancellation instead.
 */
export async function patchBackgroundJobRowIfNotCancelled(
  tenantId: string,
  jobId: string,
  values: BackgroundJobUpdate,
): Promise<typeof backgroundJobs.$inferSelect | null> {
  return withTenant(tenantId, async (tx) => {
    const [updated] = await tx
      .update(backgroundJobs)
      .set(values)
      .where(
        and(
          eq(backgroundJobs.tenantId, tenantId),
          eq(backgroundJobs.id, jobId),
          inArray(backgroundJobs.status, ["pending", "running"]),
          isNull(backgroundJobs.cancelRequestedAt),
        ),
      )
      .returning();
    return updated ?? null;
  });
}

/** Conditionally stamps the cancellation request; later requests are idempotent no-ops. */
export async function requestBackgroundJobCancellationRow(
  tenantId: string,
  jobId: string,
  requestedAt: Date,
): Promise<typeof backgroundJobs.$inferSelect | null> {
  return withTenant(tenantId, async (tx) => {
    const [updated] = await tx
      .update(backgroundJobs)
      .set({ cancelRequestedAt: requestedAt, updatedAt: requestedAt })
      .where(
        and(
          eq(backgroundJobs.tenantId, tenantId),
          eq(backgroundJobs.id, jobId),
          inArray(backgroundJobs.status, ["pending", "running"]),
          isNull(backgroundJobs.cancelRequestedAt),
        ),
      )
      .returning();
    return updated ?? null;
  });
}

/** Marks a live job cancelled (terminal) and drops its payload, like other terminal states. */
export async function markBackgroundJobCancelledRow(
  tenantId: string,
  jobId: string,
  completedAt: Date,
): Promise<typeof backgroundJobs.$inferSelect | null> {
  return withTenant(tenantId, async (tx) => {
    const [updated] = await tx
      .update(backgroundJobs)
      .set({
        status: "cancelled",
        completedAt,
        payload: {},
        updatedAt: completedAt,
      })
      .where(
        and(
          eq(backgroundJobs.tenantId, tenantId),
          eq(backgroundJobs.id, jobId),
          inArray(backgroundJobs.status, ["pending", "running"]),
        ),
      )
      .returning();
    return updated ?? null;
  });
}
