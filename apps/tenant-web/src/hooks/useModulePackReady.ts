import { useEffect, useState } from "react";
import { ensureEnglishModulePackForPath } from "@mms/fe-core/i18n";

/** Paths whose module dictionary has loaded; revisiting one needs no wait. */
const loadedPaths = new Set<string>();

/** Test seam: forget which paths have loaded. */
export function resetModulePackReadyCache(): void {
  loadedPaths.clear();
}

/**
 * Whether the English module dictionary for `pathname` is ready to render.
 *
 * Always `true` when `enabled` is false. A failed load still reports ready (the
 * core pack stays usable) but is not remembered, so the next visit retries it.
 */
export function useModulePackReady(pathname: string, enabled: boolean): boolean {
  const [settledPath, setSettledPath] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || loadedPaths.has(pathname)) return;
    let active = true;
    void ensureEnglishModulePackForPath(pathname)
      .then(() => {
        loadedPaths.add(pathname);
      })
      .catch(() => {
        /* keep the core pack usable if the module chunk fails */
      })
      .finally(() => {
        if (active) setSettledPath(pathname);
      });
    return () => {
      active = false;
    };
  }, [enabled, pathname]);

  return !enabled || settledPath === pathname || loadedPaths.has(pathname);
}
