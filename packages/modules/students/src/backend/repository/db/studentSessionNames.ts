import { eq } from "drizzle-orm";
import { sessions } from "@mms/db/schema";
import { withTenantRead } from "@mms/db/context";

/** Session id to name for one workspace, including past and deleted sessions a student may keep. */
export async function findSessionNamesSql(tenant: string): Promise<Map<string, string>> {
  const subdomain = tenant.trim().toLowerCase();
  return withTenantRead(subdomain, async (tx) => {
    const rows = await tx
      .select({ id: sessions.id, name: sessions.name })
      .from(sessions)
      .where(eq(sessions.workspaceSubdomain, subdomain));
    return new Map(rows.map((row) => [String(row.id), row.name]));
  });
}
