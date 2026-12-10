import React from "react";
import { HasanatDataHostProvider } from "@mms/mod-hasanat/frontend/tenant/host";
import { useModulePermissions, usePermissions } from "@/tenant/hooks/usePermissions";

/**
 * Permission-only hasanat binding for the analytics scopes.
 *
 * The report tier binds hasanat's cross-module *query* hooks
 * (`analyticsReportBindings` → `useWidgetCollections` → `useHasanatDistributionsCollection`
 * / `useHasanatDenomsCollection`), and those resolve the hasanat permission host on
 * every page: Home's widget tier and widget builder, and every module's Reports tab.
 * `ModuleHostScope` only mounts the full hasanat bridge on `/hasanat-cards`, so those
 * surfaces threw "HasanatHostProvider is missing above this component".
 *
 * Mounting the full bridge here would work but costs 81 KiB Brotli on Home's
 * first-visit closure (the hasanat pickers, config hooks and reports tier). The report
 * tier only reads permissions, so this binds the data half — the same app hooks the
 * full bridge passes, and `@/tenant/hooks/usePermissions` is already in both scopes'
 * graph.
 */
export function HasanatDataHostBridge({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <HasanatDataHostProvider value={{ usePermissions, useModulePermissions }}>
      {children}
    </HasanatDataHostProvider>
  );
}
