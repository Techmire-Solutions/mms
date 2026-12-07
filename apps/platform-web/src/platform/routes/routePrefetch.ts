import { PLATFORM_CONSOLE_ENTRIES } from "@/platform/routes/apexRouteRegistry";

const prefetched = new Set<string>();

const LOADERS_BY_PATH: ReadonlyMap<string, () => Promise<unknown>> = new Map(
  PLATFORM_CONSOLE_ENTRIES.filter((entry) => entry.loader).map((entry) => [
    entry.path,
    entry.loader as () => Promise<unknown>,
  ]),
);

/**
 * Warm the JS chunk for a console route path (idempotent).
 *
 * Best-effort by design: a failed warm must never surface as an unhandled
 * rejection, and tests are skipped because a warm that resolves after the
 * vitest environment is torn down raises `EnvironmentTeardownError`.
 */
export function prefetchPlatformRoute(path: string): void {
  if (import.meta.env.MODE === "test") return;
  const loader = LOADERS_BY_PATH.get(path);
  if (!loader || prefetched.has(path)) return;
  prefetched.add(path);
  loader().catch(() => {
    // Ignore — prefetch is an optimisation, not a correctness requirement.
  });
}
