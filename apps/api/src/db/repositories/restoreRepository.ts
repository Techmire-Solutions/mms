import { sql } from "drizzle-orm";
import { activeDb } from "@mms/db/client";

/**
 * Backup/restore SQL adapter. The `allow_hard_purge` flag is transaction-local and
 * must be set on the connection the restore transaction already holds, which
 * `activeDb()` resolves through AsyncLocalStorage.
 */
export async function allowHardPurgeForRestore(): Promise<void> {
  await activeDb().execute(sql`SET LOCAL app.allow_hard_purge = 'true'`);
}
