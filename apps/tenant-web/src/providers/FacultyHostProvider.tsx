import React from "react";
import { FacultyHostProvider, type FacultyHostValue } from "@mms/mod-faculty/frontend/tenant/host";
import { configureFacultyCrossModuleKeys } from "@mms/mod-faculty/frontend/tenant/crossModuleKeys";
import { configureFacultyUsersInvalidator } from "@mms/mod-faculty/frontend/tenant/host/usersInvalidation";
import { STUDENTS_QUERY_KEY } from "@mms/mod-students/frontend/tenant/hooks/studentsQueryKeys";
import { useFacultyConfig } from "@/hooks/useStandardModuleConfig";
import { usePermissions, useModulePermissions } from "@/tenant/hooks/usePermissions";
import { useWorkspaceRoles } from "@/tenant/hooks/useWorkspaceRoles";
import { useWorkspaceToday } from "@/hooks/useWorkspaceToday";
import { useBranding } from "@/tenant/hooks/useBranding";
import { useIndustryTerminology } from "@/tenant/hooks/useIndustryTerminology";
import { useMessageComposerState } from "@/hooks/useMessageComposerState";
import { useModuleSettingsEditor } from "@/tenant/hooks/useModuleSettingsEditor";
import * as users from "@/tenant/hooks/collections/users";
import * as sessions from "@/tenant/hooks/collections/sessions";
import * as contacts from "@/tenant/hooks/collections/contacts";
import ContactPicker from "@/components/contactLink/ContactPicker";
import { ModuleTierPage } from "@/components/app/ModuleTierPage";
import { ModuleReports, KPISummary } from "@/tenant/components/lazyModuleReports";
import { LazyTenantMessageComposer as TenantMessageComposer } from "@/providers/LazyTenantMessageComposer";

configureFacultyUsersInvalidator(users.invalidateUsersQueries);

configureFacultyCrossModuleKeys({
  contacts: contacts.CONTACTS_QUERY_KEY,
  students: STUDENTS_QUERY_KEY,
});

/** Binds the app's RBAC + cross-feature collections into the faculty module host. */
export function FacultyHostBridge({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <FacultyHostProvider
      value={{
        useFacultyConfig,
        useWorkspaceRoles,
        usePermissions,
        useModulePermissions,
        useWorkspaceToday,
        useBranding,
        useIndustryTerminology,
        useMessageComposerState,
        useModuleSettingsEditor,
        users: {
          useUsersContractList: users.useUsersContractList,
          useCreateWorkspaceRole: users.useCreateWorkspaceRole,
          RoleFormModal: users.RoleFormModal as FacultyHostValue["users"]["RoleFormModal"],
        },
        sessions: {
          useSessions: sessions.useSessions,
          useSessionsCollection: sessions.useSessionsCollection,
        },
        contacts: { useContactById: contacts.useContactById },
        ContactPicker: ContactPicker as unknown as FacultyHostValue["ContactPicker"],
        ModuleTierPage: ModuleTierPage as unknown as FacultyHostValue["ModuleTierPage"],
        ModuleReports: ModuleReports as unknown as FacultyHostValue["ModuleReports"],
        KPISummary: KPISummary as unknown as FacultyHostValue["KPISummary"],
        TenantMessageComposer:
          TenantMessageComposer as unknown as FacultyHostValue["TenantMessageComposer"],
      }}
    >
      {children}
    </FacultyHostProvider>
  );
}
