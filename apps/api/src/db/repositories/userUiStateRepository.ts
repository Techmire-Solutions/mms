import { and, eq } from "drizzle-orm";
import { withTenant } from "@mms/db/context";
import { userUiPreferences } from "@mms/db/schema/system";

/**
 * Per-user UI state storage (adapter). Extracted from `services/auth/userUiStateService.ts`
 * so the kernel service never imports Drizzle (`mms-structure-naming.mdc` §1).
 */

export async function loadUserUiState(
  subdomain: string,
  userId: string,
): Promise<Record<string, unknown> | null> {
  return withTenant(subdomain, async (tx) => {
    const [record] = await tx
      .select({ state: userUiPreferences.state })
      .from(userUiPreferences)
      .where(
        and(
          eq(userUiPreferences.workspaceSubdomain, subdomain),
          eq(userUiPreferences.userId, userId),
        ),
      );
    return record?.state ?? null;
  });
}

export async function saveUserUiState(
  subdomain: string,
  userId: string,
  state: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  return withTenant(subdomain, async (tx) => {
    const [row] = await tx
      .insert(userUiPreferences)
      .values({ workspaceSubdomain: subdomain, userId, state })
      .onConflictDoUpdate({
        target: [userUiPreferences.workspaceSubdomain, userUiPreferences.userId],
        set: { state, updatedAt: new Date() },
      })
      .returning({ state: userUiPreferences.state });
    return row?.state ?? null;
  });
}
