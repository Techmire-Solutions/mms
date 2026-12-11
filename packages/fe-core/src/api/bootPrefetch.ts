/**
 * Boot-request prefetch.
 *
 * The authenticated boot is four *serial* round trips: the session probe, then
 * settings + branding (they wait on the resolved tenant), then module access, then
 * the dashboard queries. On a 150 ms-RTT mobile profile each leg costs ~0.5-1.3 s,
 * and the measured Waterfall in `perf/BASELINE.md` (round 31) shows the first real
 * dashboard content landing ~8.5 s after FCP/LCP are already done at ~2 s. That
 * serialisation, not any single endpoint, is what holds Speed Index at ~6 s.
 *
 * Starting the requests that do not depend on each other *in parallel*, at the top
 * of the entry module rather than after the providers mount, removes whole legs
 * without touching the response shapes: `apiFetch` takes the in-flight response
 * instead of issuing a second request, and anything not prefetched keeps working
 * exactly as before.
 *
 * Two rules keep this safe:
 *
 * 1. **A response body is single-read**, so `take` removes the entry. A second
 *    caller for the same path simply issues its own request — never a broken body.
 * 2. **Failures are not cached.** A rejected prefetch is dropped so the real caller
 *    performs a normal request and its own error handling still runs.
 *
 * This is deliberately NOT an inline `<script>` in `index.html`: that variant was
 * prototyped and reverted because starting fetches before the entry bundle ran
 * stalled the boot (`perf/BASELINE.md`, round 32). Here the prefetch is issued by
 * the same module graph that consumes it, so ordering is the app's own.
 */

/** Paths started in parallel during boot. Keep in step with the boot consumers. */
export function bootPrefetchPaths(subdomain: string | null): string[] {
  const paths = [
    "/api/auth/session",
    "/api/db/objects/global_settings",
    "/api/db/objects/branding",
  ];
  if (subdomain) {
    paths.push(`/api/workspace/by-subdomain/${encodeURIComponent(subdomain)}`);
  }
  return paths;
}

/**
 * A `Map` rather than a record: `Record<string, T>` declares every key as present,
 * so `if (!prefetched[path])` type-checks as dead code and the guard cannot be
 * trusted. `Map.get` returns `T | undefined`, which is the truth here.
 */
type BootPrefetchStore = Map<string, Promise<Response>>;

interface BootPrefetchGlobal {
  __MMS_BOOT_PREFETCH__?: BootPrefetchStore;
}

function store(): BootPrefetchStore {
  const scope = globalThis as BootPrefetchGlobal;
  scope.__MMS_BOOT_PREFETCH__ ??= new Map();
  return scope.__MMS_BOOT_PREFETCH__;
}

/**
 * Starts `paths` in parallel and records them for `takeBootPrefetchedResponse`.
 * Never throws: a prefetch is an optimisation, so a failure just means the normal
 * request happens instead.
 */
export function startBootPrefetch(paths: readonly string[], fetchImpl: typeof fetch = fetch): void {
  const prefetched = store();
  for (const path of paths) {
    if (prefetched.has(path)) continue;
    let pending: Promise<Response>;
    try {
      pending = fetchImpl(path, {
        credentials: "include",
        headers: { accept: "application/json" },
      });
    } catch {
      continue;
    }
    prefetched.set(
      path,
      pending.catch((error: unknown) => {
        // Drop the entry so the real caller runs its own request *and* its own error
        // handling; a cached rejection would surface here instead of at the caller.
        prefetched.delete(path);
        throw error;
      }),
    );
  }
}

/**
 * Returns the in-flight boot request for `path` and removes it.
 *
 * Removed because a `Response` body can only be read once — handing the same
 * instance to two consumers would leave the second with a consumed body.
 */
export function takeBootPrefetchedResponse(path: string): Promise<Response> | undefined {
  const prefetched = (globalThis as BootPrefetchGlobal).__MMS_BOOT_PREFETCH__;
  const pending = prefetched?.get(path);
  if (!pending || !prefetched) return undefined;
  prefetched.delete(path);
  return pending;
}

/** Test seam: forget every recorded prefetch. */
export function resetBootPrefetch(): void {
  delete (globalThis as BootPrefetchGlobal).__MMS_BOOT_PREFETCH__;
}
