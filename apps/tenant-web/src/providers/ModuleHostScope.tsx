import React, { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { useLocation } from "react-router-dom";
import "@/lib/print/registerPrintBranding";
import { ContactsHostBridge } from "@/providers/ContactsHostProvider";
import { MessagingHostBridge } from "@/providers/MessagingHostProvider";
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
 * Two hosts cannot be route-scoped because other modules' pages consume them
 * during render, so `GlobalHostScope` mounts them once for the whole shell:
 *
 * - `contacts` — `ContactConfigProvider` sits above the router outlet (cross-module
 *   pickers need contact fields/preferences on every page) and reads the host.
 * - `messaging` — `EntityMessagingActions` (inside `@mms/ui`) is rendered by the
 *   student, contact, obligation, faculty and hasanat tables and by a dashboard
 *   widget, so any route can reach it.
 *
 * Every other host — including `faculty` and `hasanatCards` — is resolved from
 * the active route alone, so the Home route never pays for their bridges. One
 * route needs a second host: the examinations bridge mounts the sessions host
 * too, because the shared academic-catalog picker in the exam form resolves
 * sessions host hooks during render. That composition lives in
 * `ExaminationsHostProvider` and stays route-scoped (sessions is not global).
 *
 * One consumer does not live in a module page: the analytics report tier binds
 * hasanat's collection hooks (`useWidgetCollections`, the widget builder and every
 * Reports tab), and those resolve the hasanat *permission* host. `AnalyticsHostBridge`
 * mounts that half (`HasanatDataHostBridge`) for the report surfaces, so do not add
 * `hasanatCards` back to the global set — and any future host-bound collection binding
 * belongs in the analytics scope the same way, not in a global mount.
 */

/** Routes whose bridge is mounted globally rather than per route. */
export const GLOBAL_HOST_ENTRY_IDS: ReadonlySet<string> = new Set(["contacts", "messaging"]);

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
 * Global scope: the hosts that cross-module surfaces read during render.
 * Mounted once above the shell so shared pickers/actions work on every page.
 */
export function GlobalHostScope({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <ContactsHostBridge>
      <MessagingHostBridge>{children}</MessagingHostBridge>
    </ContactsHostBridge>
  );
}

/** @deprecated Use `GlobalHostScope`; kept while call sites migrate. */
export const ContactsHostScope = GlobalHostScope;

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
