import React from "react";
import { ModuleOverlayLoadingFallback } from "@mms/fe-core/components/ModuleOverlayLoadingChrome";

const Impl = React.lazy(() => import("@/tenant/components/messaging/TenantMessageComposer"));

/**
 * Lazy handle for the shared message composer.
 *
 * Every module host bridge binds the composer so module pages can open it from a
 * drawer or a bulk action. Bound statically it put the composer closure (the
 * composer, recipient pickers, modal chrome and SMS utilities) in the
 * authenticated shell's first render on *every* page — including Home, which
 * never opens it. The host contract types the binding as a plain component, so
 * this wrapper keeps the call sites unchanged and owns its own Suspense
 * boundary: a module that renders it without one shows nothing until the chunk
 * arrives instead of throwing.
 */
export function LazyTenantMessageComposer(
  props: React.ComponentProps<typeof Impl>,
): React.JSX.Element {
  return (
    <React.Suspense fallback={<ModuleOverlayLoadingFallback />}>
      <Impl {...props} />
    </React.Suspense>
  );
}

export default LazyTenantMessageComposer;
