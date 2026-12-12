import { and, eq, inArray, isNull } from "drizzle-orm";
import { sessionClasses, sessionRegistrationLinks, sessions } from "@mms/db/schema";
import type { TenantTransaction } from "@mms/db/context";
import { ConflictError, NotFoundError } from "@mms/be-core/http/errors";

const t = sessionRegistrationLinks;

/**
 * Write-time referential guards for `session_registration_links`.
 *
 * A registration link is the *public* entry point for a session, so a link that points at the wrong
 * (or a missing) session is not a cosmetic defect: the public application path would accept
 * submissions against it. Row-level security scopes these queries to the caller's workspace, but it
 * cannot tell whether `session_id` names a session that actually exists, or whether the attached
 * class ids belong to that session.
 *
 * Both checks read their own rows inside the caller's transaction so the write and its validation
 * commit or roll back together.
 */

/**
 * Refuses an edit of a link row that already exists for this id.
 *
 * The upsert below cannot recreate the row (the primary key still conflicts), and its conflict
 * branch is a plain `DO UPDATE`, so without this guard the caller received a 200 carrying the
 * archived link's stale values while nothing was written — a silent no-op write. This replaced an
 * `ON CONFLICT … DO UPDATE … WHERE`, which produced exactly that silent no-op.
 */
export function assertLinkNotArchived(
  existing: { sessionId: string; deletedAt?: Date | null } | undefined,
): void {
  if (existing) {
    throw new ConflictError("This registration link was archived — restore it before editing");
  }
}

/**
 * The link's id may not be re-pointed at a different session.
 *
 * Reads the row for this id; a row whose `sessionId` differs from the requested one means the
 * caller is addressing another session's link, which must not be revealed or overwritten.
 */
export function assertLinkOwnership(
  existing: { sessionId: string } | undefined,
  inputSessionId: string,
): void {
  if (existing && existing.sessionId !== inputSessionId) {
    throw new NotFoundError("Registration link not found");
  }
}

/** The target session must be a live session of this workspace. */
export async function assertSessionExists(
  tx: TenantTransaction,
  subdomain: string,
  sessionId: string,
): Promise<void> {
  const [session] = await tx
    .select({ id: sessions.id })
    .from(sessions)
    .where(
      and(
        eq(sessions.workspaceSubdomain, subdomain),
        eq(sessions.id, sessionId),
        isNull(sessions.deletedAt),
      ),
    )
    .limit(1);
  if (!session) throw new NotFoundError("Session not found");
}

/**
 * Every attached class id must belong to the target session. Without this a foreign (or simply
 * nonexistent) class id was accepted and became visible through the link's class list.
 */
export async function assertClassesBelongToSession(
  tx: TenantTransaction,
  subdomain: string,
  sessionId: string,
  classIds: string[],
): Promise<void> {
  const unique = [...new Set(classIds)];
  if (unique.length === 0) return;
  const owned = await tx
    .select({ id: sessionClasses.id })
    .from(sessionClasses)
    .where(
      and(
        eq(sessionClasses.workspaceSubdomain, subdomain),
        eq(sessionClasses.sessionId, sessionId),
        inArray(sessionClasses.id, unique),
      ),
    );
  const ownedIds = new Set(owned.map((row: { id: string }) => row.id));
  const foreign = unique.filter((classId) => !ownedIds.has(classId));
  if (foreign.length > 0) {
    throw new NotFoundError(`Unknown class for this session: ${foreign.join(", ")}`);
  }
}

/** The link row as the guards need it (session ownership + archive state). */
export async function findLinkGuardState(
  tx: TenantTransaction,
  subdomain: string,
  id: string,
): Promise<{ sessionId: string; deletedAt: Date | null } | undefined> {
  const [row] = await tx
    .select({ sessionId: t.sessionId, deletedAt: t.deletedAt })
    .from(t)
    .where(and(eq(t.workspaceSubdomain, subdomain), eq(t.id, id)))
    .limit(1);
  return row;
}
