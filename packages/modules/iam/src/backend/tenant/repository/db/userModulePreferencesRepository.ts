import { and, eq, or, sql } from "drizzle-orm";
import { userModulePreferences } from "@mms/db/schema";
import { withTenant, withTenantRead } from "@mms/db/context";
import { createWorkspaceSingletonJsonRepo } from "@mms/be-core/data";
import { toNaiveTimestamp } from "./tenantUserSinglePersist.js";

const repo = createWorkspaceSingletonJsonRepo({
  table: userModulePreferences,
  jsonColumn: "preferences",
});

export const getUserModulePreferencesByWorkspace = repo.getByWorkspace;
export const getUserModulePreferencesByWorkspaces = repo.getByWorkspaces;
export const upsertUserModulePreferences = repo.upsert;
export const listAllUserModulePreferencesByWorkspace = repo.listAllByWorkspace;
export const replaceUserModulePreferencesForWorkspace = repo.replaceForWorkspace;

export async function getUserModulePreferencesRow(workspaceSubdomain: string): Promise<{
  preferences: Record<string, unknown>;
  updatedAt: Date;
} | null> {
  const subdomain = workspaceSubdomain.trim().toLowerCase();
  if (!subdomain) return null;
  return withTenantRead(subdomain, async (tx) => {
    const rows = await tx
      .select({
        preferences: userModulePreferences.preferences,
        updatedAt: userModulePreferences.updatedAt,
      })
      .from(userModulePreferences)
      .where(eq(userModulePreferences.workspaceSubdomain, subdomain))
      .limit(1);
    const row = rows[0];
    if (!row || !row.preferences || typeof row.preferences !== "object") return null;
    return { preferences: row.preferences, updatedAt: row.updatedAt };
  });
}

export async function upsertUserModulePreferencesWithOcc(
  workspaceSubdomain: string,
  preferences: Record<string, unknown>,
  expectedUpdatedAt?: string | Date,
): Promise<{ status: "updated"; updatedAt: Date } | { status: "conflict" }> {
  const subdomain = workspaceSubdomain.trim().toLowerCase();
  const now = new Date();
  let expectedDate: Date | null = null;
  if (expectedUpdatedAt !== undefined) {
    expectedDate =
      expectedUpdatedAt instanceof Date ? expectedUpdatedAt : new Date(expectedUpdatedAt);
    if (Number.isNaN(expectedDate.getTime())) {
      return { status: "conflict" };
    }
  }

  const outcome = await withTenant(subdomain, async (tx) => {
    if (!expectedDate) {
      await tx
        .insert(userModulePreferences)
        .values({ workspaceSubdomain: subdomain, preferences, updatedAt: now })
        .onConflictDoUpdate({
          target: userModulePreferences.workspaceSubdomain,
          set: { preferences, updatedAt: now },
        });
      return { status: "updated" as const, updatedAt: now };
    }
    const naiveExpected = toNaiveTimestamp(expectedDate);
    const updated = await tx
      .update(userModulePreferences)
      .set({ preferences, updatedAt: now })
      .where(
        and(
          eq(userModulePreferences.workspaceSubdomain, subdomain),
          or(
            sql`date_trunc('milliseconds', ${userModulePreferences.updatedAt}) = ${naiveExpected}::timestamp`,
            sql`date_trunc('milliseconds', ${userModulePreferences.updatedAt}) = ${expectedDate.toISOString()}::timestamptz`,
          ),
        ),
      )
      .returning({ updatedAt: userModulePreferences.updatedAt });
    if (updated.length === 0) {
      return { status: "conflict" as const };
    }
    return { status: "updated" as const, updatedAt: updated[0]?.updatedAt ?? now };
  });

  if (outcome.status === "updated") {
    await repo.evictCache(subdomain);
  }
  return outcome;
}
