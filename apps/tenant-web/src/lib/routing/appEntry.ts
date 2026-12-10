import { TENANT_APP_ENTRIES, TENANT_PATHS, type TenantAppEntry } from "./moduleRegistry";

/**
 * Most specific registered tenant entry for a pathname.
 *
 * Home only matches itself (its `"/"` prefix would otherwise swallow every
 * path); every other entry owns its subtree, so `/faculty/teacher/42` resolves
 * to the faculty entry. Mirrors `isNavPathActive` deliberately instead of
 * importing it: `@mms/fe-core/config/routes` imports `moduleRegistry`, and this
 * keeps the module graph acyclic.
 */
export function findTenantAppEntry(pathname: string): TenantAppEntry | undefined {
  const matches = TENANT_APP_ENTRIES.filter((entry) =>
    entry.path === TENANT_PATHS.home
      ? pathname === TENANT_PATHS.home
      : pathname === entry.path || pathname.startsWith(`${entry.path}/`),
  );
  return matches.sort((a, b) => b.path.length - a.path.length)[0];
}
