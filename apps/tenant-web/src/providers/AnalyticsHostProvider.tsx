import React from "react";
import { bindAnalyticsHost } from "@/providers/analyticsHostBindings";
import { HasanatDataHostBridge } from "@/providers/HasanatDataHostBridge";

/**
 * Binds the app report collections, widgets and libs into the analytics module host,
 * and mounts the module data hosts those bindings resolve.
 *
 * The report tier binds hasanat's cross-module collection hooks
 * (`analyticsReportBindings` → `useWidgetCollections` → `useHasanatDistributionsCollection`
 * / `useHasanatDenomsCollection`), and those read the hasanat permission host.
 * `ModuleHostScope` only mounts the *active route's* bridge, so on Home and on every
 * other module's Reports tab there was no provider above them and they threw
 * "HasanatHostProvider is missing above this component". Mounting the permission half
 * here covers both analytics scopes — `AnalyticsHostScope` on Home (widget tier + widget
 * builder) and `ReportAnalyticsHostScope` for Reports — without putting the full hasanat
 * bridge, and its 81 KiB of pickers/config/reports graph, on the dashboard boot path.
 *
 * A nested provider is harmless on the hasanat route, where `ModuleHostScope` already
 * mounts the full bridge with the same app hooks.
 */
export function AnalyticsHostBridge({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  bindAnalyticsHost();
  return <HasanatDataHostBridge>{children}</HasanatDataHostBridge>;
}
