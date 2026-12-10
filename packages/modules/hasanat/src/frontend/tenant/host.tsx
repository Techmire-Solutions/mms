import { createContext, useContext, type ComponentType } from "react";

/** Loose callable shape for host-bound query/hook surfaces. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type HasanatHostHook = (...args: any[]) => any;

export interface HasanatHostValue extends HasanatDataHostValue {
  useHasanatConfig: HasanatHostHook;
  useGenericModuleExport: HasanatHostHook;
  useBrandPalette: HasanatHostHook;
  useMessageComposerState: HasanatHostHook;
  useBranding: HasanatHostHook;
  useWorkspaceToday: HasanatHostHook;
  useSessionsCollection: HasanatHostHook;
  useModuleSettingsEditor: HasanatHostHook;
  ModuleReportsTier: ComponentType<any>;
  TenantMessageComposer: ComponentType<any>;
  UserActorSelect: ComponentType<any>;
  RegistryPersonSelect: ComponentType<any>;
  SessionClassSectionSelect: ComponentType<any>;
  useStaticEntityDescriptor: HasanatHostHook;
  hasanatEntityDescriptor: unknown;
  sessionIdForClass: HasanatHostHook;
}

/**
 * Permission surface of the hasanat host.
 *
 * Split out from the UI host because hasanat's *cross-module query* hooks run outside
 * the hasanat route: the analytics report tier binds them (`useWidgetCollections`, the
 * widget builder and every Reports tab), and they only resolve `usePermissions`. The
 * analytics scopes mount this half, so the report tier gets real workspace RBAC without
 * pulling the hasanat pickers, config hooks and reports tier onto the Home boot path.
 * Module UI still resolves the full `useHasanatHost()` from its own route bridge.
 */
export interface HasanatDataHostValue {
  usePermissions: HasanatHostHook;
  useModulePermissions: HasanatHostHook;
}

const HasanatDataHostContext = createContext<HasanatDataHostValue | null>(null);

export const HasanatDataHostProvider = HasanatDataHostContext.Provider;

const HasanatHostContext = createContext<HasanatHostValue | null>(null);

export const HasanatHostProvider = HasanatHostContext.Provider;

export function useHasanatDataHost(): HasanatDataHostValue {
  const value = useContext(HasanatDataHostContext);
  if (value) return value;
  if (import.meta.env?.MODE === "test") return TEST_DATA_HOST;
  throw new Error("HasanatDataHostProvider is missing above this component");
}

/**
 * App-bound hasanat host: RBAC, standard-module config, shared export/composer
 * hooks and the reports tier stay app-side. Module UI never imports `@/…`.
 */
export function useHasanatHost(): HasanatHostValue {
  const value = useContext(HasanatHostContext);
  if (value) return value;
  if (import.meta.env?.MODE === "test") return TEST_HOST;
  throw new Error("HasanatHostProvider is missing above this component");
}

const allow = () => true;
const emptyHook = () => ({});
const TEST_DATA_HOST: HasanatDataHostValue = {
  usePermissions: () => ({ can: allow, permissions: [] }),
  useModulePermissions: () => ({
    canRead: true,
    canWrite: true,
    canManage: true,
    canDelete: true,
    canExport: true,
    canReports: true,
    canViewSetup: true,
    canEditSetup: true,
    canOverrideLock: true,
    canClearLogs: true,
    canRestoreLogs: true,
  }),
};
const TEST_HOST: HasanatHostValue = {
  ...TEST_DATA_HOST,
  useHasanatConfig: emptyHook,
  useGenericModuleExport: () => ({ handleExport: async () => {}, isExporting: false }),
  useBrandPalette: emptyHook,
  useMessageComposerState: emptyHook,
  useBranding: emptyHook,
  useWorkspaceToday: () => "2026-01-01",
  useSessionsCollection: () => [],
  useModuleSettingsEditor: emptyHook,
  ModuleReportsTier: () => null,
  TenantMessageComposer: () => null,
  UserActorSelect: () => null,
  RegistryPersonSelect: () => null,
  SessionClassSectionSelect: () => null,
  useStaticEntityDescriptor: () => ({}),
  hasanatEntityDescriptor: {},
  sessionIdForClass: () => "",
};
