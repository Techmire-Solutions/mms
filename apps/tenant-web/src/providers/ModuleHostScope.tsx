import React, { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { useLocation } from "react-router-dom";
import "@/lib/print/registerPrintBranding";
import { ContactsHostBridge } from "@/providers/ContactsHostProvider";
import { findTenantAppEntry } from "@/lib/routing/appEntry";
import {
  MODULE_HOST_BRIDGE_LOADERS,
  type ModuleHostBridgeLoader,
} from "@/providers/moduleHostBridgeLoaders";

/**
 * Module host wiring for the authenticated shell.
 *
 * A "host bridge" is nothing but a React context provider: it injects the app's
 * query hooks, permission hooks and shared widgets into a vertical module, which
 * keeps the module packages free of `@/` imports. Bridges are config-only — they
 * render children and never gate them — but each one statically imports its
 * module's hooks, tables and modals, so mounting all of them pulled every
 * module's graph into the shell's first render.
 *
 * Every module page resolves only its OWN host (`useContactsHost()` inside the
 * contacts module, `useStudentsHost()` inside students, …), so the shell now
 * mounts exactly one bridge: the one belonging to the active route, looked up by
 * entry id in `MODULE_HOST_BRIDGE_LOADERS`.
 *
 * `contacts` is the one exception and is mounted globally by `ContactsHostScope`:
 * `ContactConfigProvider` sits above the router outlet (cross-module pickers need
 * contact fields/preferences on every page), and that provider reads the contacts
 * host during render.
 */

/** Routes whose bridge is mounted globally rather than per route. */
export const GLOBAL_HOST_ENTRY_IDS: ReadonlySet<string> = new Set(["contacts"]);

/**
 * One lazy component per entry id. The cache is module-level so React sees a
 * stable component type across navigations inside the same module (a fresh
 * `lazy()` per render would remount the page subtree on every navigation).
 */
const lazyBridges = new Map<
  string,
  LazyExoticComponent<ComponentType<{ children: React.ReactNode }>>
>();

function lazyBridgeFor(entryId: string, loader: ModuleHostBridgeLoader) {
  const cached = lazyBridges.get(entryId);
  if (cached) return cached;
  const created = lazy(loader);
  lazyBridges.set(entryId, created);
  return created;
}

/**
 * Global scope: the contacts host, required by `ContactConfigProvider`.
 * Mounted once above the shell so cross-module contact pickers work everywhere.
 */
export function ContactsHostScope({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <ContactsHostBridge>{children}</ContactsHostBridge>;
}

/**
 * Per-route scope: mounts the active route's host bridge around the page.
 *
 * Rendered *inside* the shell's content `Suspense`, so a bridge chunk that is
 * still streaming shows the module skeleton in the content area only — the
 * shell chrome (sidebar, top bar, greeting) paints without waiting for it.
 */
export function ModuleHostScope({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { pathname } = useLocation();
  const entry = findTenantAppEntry(pathname);
  const loader = entry ? MODULE_HOST_BRIDGE_LOADERS[entry.id] : undefined;
  if (!entry || !loader || GLOBAL_HOST_ENTRY_IDS.has(entry.id)) {
    return <>{children}</>;
  }
  const Bridge = lazyBridgeFor(entry.id, loader);
  return <Bridge>{children}</Bridge>;
}
