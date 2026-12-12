import React from "react";
import { useLocation } from "react-router-dom";
import { AppPageShellSkeleton } from "@mms/ui";
import { useModulePackReady } from "@/hooks/useModulePackReady";

/**
 * Holds only the page area on a skeleton while the next module's dictionary
 * loads, so the sidebar and top bar stay mounted across module navigation.
 */
export function ModulePackGate({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { pathname } = useLocation();
  const ready = useModulePackReady(pathname, true);
  return ready ? <>{children}</> : <AppPageShellSkeleton />;
}
