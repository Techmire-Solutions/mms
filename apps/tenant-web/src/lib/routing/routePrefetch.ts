import { TENANT_ROUTE_LOADERS } from "@/lib/routing/moduleRegistry";

const prefetched = new Set<string>();

function loadersForCurrentHost(): Readonly<Record<string, () => Promise<unknown>>> {
  return TENANT_ROUTE_LOADERS;
}

/**
 * Warm the JS chunk for a route path (idempotent, host-aware).
 *
 * Best-effort by design:
 * - Disabled under test — a warm that resolves after the vitest environment is
 *   torn down raises an `EnvironmentTeardownError`.
 * - Loader rejections are swallowed; a failed warm must never surface as an
 *   unhandled rejection.
 */
export function prefetchRoute(path: string): void {
  if (import.meta.env.MODE === "test") return;

  const loader = loadersForCurrentHost()[path];
  if (!loader || prefetched.has(path)) {
    return;
  }
  prefetched.add(path);
  loader().catch(() => {
    // Ignore — prefetch is an optimisation, not a correctness requirement.
  });
}

/**
 * Warm the chunk for a concrete URL pathname (`/students/123` → the
 * `/students` loader). Picks the longest matching registry path so nested
 * routes resolve correctly; unknown paths are a no-op.
 */
export function prefetchRouteForPath(pathname: string): void {
  const match = Object.keys(loadersForCurrentHost())
    .filter((path) => pathname === path || pathname.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length)[0];
  if (match) prefetchRoute(match);
}
