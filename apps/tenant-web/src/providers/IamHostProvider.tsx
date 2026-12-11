import React from "react";
import { configureIamHost, type IamHostValue } from "@mms/mod-iam/frontend/tenant/host";
import { usePermissions, useModulePermissions } from "@/tenant/hooks/usePermissions";
import { useWorkspaceRoles } from "@/tenant/hooks/useWorkspaceRoles";
import { useGlobalSettings } from "@/tenant/hooks/useGlobalSettings";
import { useModuleSettingsEditor } from "@/tenant/hooks/useModuleSettingsEditor";
import { useUsersConfig } from "@/hooks/useStandardModuleConfig";
import { useUserWorkspaceRolesMutation } from "@/tenant/hooks/useUserWorkspaceRolesMutation";
import { useWorkspaceToday } from "@/hooks/useWorkspaceToday";
import { useMessageComposerState } from "@/hooks/useMessageComposerState";
import { useContactById } from "@/tenant/hooks/collections/contacts";
import { useUsersContractVerifyEmail } from "@/tenant/hooks/collections/users";
import { useTenantProfile } from "@/tenant/hooks/useTenantProfile";
import * as reportDateUtils from "@mms/mod-analytics/frontend/tenant/lib/reportDateUtils";
import ContactPicker from "@/components/contactLink/ContactPicker";
import { TenantMessageComposerLauncher } from "@/tenant/components/messaging/TenantMessageComposerLauncher";
import { ModuleReportsTier, ReportDataGridContainer } from "@/tenant/components/lazyModuleReports";

/** Binds the app's RBAC, config, collections, composer and reports surfaces into the IAM host. */
export function IamHostBridge({ children }: { children: React.ReactNode }): React.JSX.Element {
  configureIamHost({
    usePermissions,
    useModulePermissions,
    useWorkspaceRoles,
    useGlobalSettings,
    useModuleSettingsEditor,
    useUsersConfig,
    useUserWorkspaceRolesMutation,
    useWorkspaceToday,
    useMessageComposerState,
    useContactById,
    useUsersContractVerifyEmail,
    useTenantProfile,
    reportDateUtils: reportDateUtils as unknown as IamHostValue["reportDateUtils"],
    ContactPicker: ContactPicker as unknown as IamHostValue["ContactPicker"],
    TenantMessageComposerLauncher:
      TenantMessageComposerLauncher as unknown as IamHostValue["TenantMessageComposerLauncher"],
    ReportDataGridContainer:
      ReportDataGridContainer as unknown as IamHostValue["ReportDataGridContainer"],
    ModuleReportsTier: ModuleReportsTier as unknown as IamHostValue["ModuleReportsTier"],
  });
  return <>{children}</>;
}
