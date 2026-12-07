import { and, eq } from "drizzle-orm";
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
