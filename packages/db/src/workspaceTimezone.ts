import { loadWorkspaceRow } from "./workspaceRepositoryCache.js";

/**
 * The configured IANA timezone for a workspace, or null when unset.
 *
 * Delegates to {@link loadWorkspaceRow}, which keeps a 30 s bounded cache.
 * This used to issue an uncached `SELECT timezone` on the PRIMARY pool from
 * ~50 call sites (list + metrics endpoints call it several times per request),
 * so every such request paid an extra primary round-trip even though the auth
 * pipeline had already loaded the same workspace row.
 */
export async function findWorkspaceTimezone(subdomain: string): Promise<string | null> {
  const workspace = await loadWorkspaceRow(subdomain.trim().toLowerCase());
  return workspace?.timezone ?? null;
}
