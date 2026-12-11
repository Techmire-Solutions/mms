import { createElement } from "react";
import type { ComponentType } from "react";

export type IamHostHook = (...args: never[]) => unknown;

/** App-bound surface for the IAM tenant (users) feature. */
export interface IamHostValue {
  usePermissions: IamHostHook;
  useModulePermissions: IamHostHook;
  useWorkspaceRoles: IamHostHook;
  useGlobalSettings: IamHostHook;
  useModuleSettingsEditor: IamHostHook;
  useUsersConfig: IamHostHook;
  /** Saves the RBAC catalog (`workspaceRoles`) — the Roles editor's write. */
  useUserWorkspaceRolesMutation: IamHostHook;
  useWorkspaceToday: IamHostHook;
  useMessageComposerState: IamHostHook;
  useContactById: IamHostHook;
  useUsersContractVerifyEmail: IamHostHook;
  useTenantProfile: IamHostHook;
  reportDateUtils: { calculateReportDateRange: (...args: never[]) => unknown };
  ContactPicker: ComponentType<Record<string, unknown>>;
  TenantMessageComposerLauncher: ComponentType<Record<string, unknown>>;
  ReportDataGridContainer: ComponentType<Record<string, unknown>>;
  ModuleReportsTier: ComponentType<{ category: string }>;
}

let configured: IamHostValue | null = null;

/** Composition-root binding; called by the app provider bridge. */
export function configureIamHost(next: IamHostValue): void {
  configured = next;
}

/** App-bound host. Module UI never imports `@/…`. */
export function getIamHost(): IamHostValue {
  if (configured) return configured;
  if (import.meta.env?.MODE === "test") return TEST_HOST;
  throw new Error("IAM host is not configured (call configureIamHost)");
}

const T = () => null;
const allow = () => true;
const TEST_HOST: IamHostValue = {
  usePermissions: () => ({
    role: "admin",
    can: allow,
    canAny: allow,
    canAll: allow,
    isSuperAdmin: false,
    isAdmin: true,
    canAccessRolesAndPermissions: true,
    canManageRole: allow,
    canAssignRole: allow,
    canManageUser: allow,
    permissions: [],
  }),
  useModulePermissions: () => ({ canRead: true, canWrite: true, canManage: true, canDelete: true }),
  useWorkspaceRoles: () => [
    { id: "admin", name: "Admin", description: "" },
    { id: "teacher", name: "Teacher", description: "" },
    { id: "staff", name: "Staff", description: "" },
  ],
  useGlobalSettings: () => ({}),
  useModuleSettingsEditor: () => ({
    draft: {},
    setDraft: allow,
    save: allow,
    discardDrafts: allow,
  }),
  useUsersConfig: () => ({ statuses: [], defaults: {} }),
  useUserWorkspaceRolesMutation: () => async () => undefined,
  useWorkspaceToday: () => "2026-01-01",
  useMessageComposerState: () => ({}),
  useContactById: () => undefined,
  useUsersContractVerifyEmail: () => ({ mutate: allow, mutateAsync: allow, isPending: false }),
  useTenantProfile: () => ({ data: null, isLoading: false, isError: false, refetch: allow }),
  reportDateUtils: { calculateReportDateRange: () => ({ from: "2026-01-01", to: "2026-01-31" }) },
  ContactPicker: T,
  TenantMessageComposerLauncher: T,
  ReportDataGridContainer: ({ children }: { children?: unknown }) =>
    createElement("div", { "data-testid": "report-grid" }, children as never),
  ModuleReportsTier: ({ category }: { category: string }) =>
    createElement("div", { "data-testid": "module-reports-tier", "data-category": category }),
};
