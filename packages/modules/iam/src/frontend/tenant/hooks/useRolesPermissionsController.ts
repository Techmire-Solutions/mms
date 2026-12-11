import { useState } from "react";
import {
  excludeFacultyManagedRoles,
  filterRbacModulesForSettings,
  normalizePermissionMap,
  workspaceRoleLabel,
  type WorkspaceRole,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";
import { useGlobalSettings } from "../host/useGlobalSettings";
import { usePermissions } from "../host/usePermissions";
import { useWorkspaceRoles } from "../host/useWorkspaceRoles";
import { useUsersConfig } from "../host/useUsersConfig";
import { notify } from "@mms/fe-core/notify";
import { useRolesPermissionDraft } from "./useRolesPermissionDraft";
import { useUserWorkspaceRolesMutation } from "../host/useUserWorkspaceRolesMutation";

type PendingMatrixLeave =
  { type: "select"; role: WorkspaceRole } | { type: "edit"; target: WorkspaceRole | "new" };

export function useRolesPermissionsController({ readOnly = false }: { readOnly?: boolean } = {}) {
  const { t } = useTranslation();
  const { settings } = useUsersConfig();
  // Catalog writes go through their own writer: the Preferences updater deliberately strips
  // `workspaceRoles`, so routing role saves through it silently dropped every created role.
  const saveWorkspaceRoles = useUserWorkspaceRolesMutation();
  const globalSettings = useGlobalSettings();
  const { isAdmin, isSuperAdmin, canManageRole, canAccessRolesAndPermissions } = usePermissions();
  const loadedRoles = useWorkspaceRoles();
  const visibleModules = (() => filterRbacModulesForSettings(globalSettings.enabledModules))();
  const [roles, setRoles] = useState<WorkspaceRole[]>(() =>
    excludeFacultyManagedRoles(loadedRoles),
  );
  const [editing, setEdit] = useState<WorkspaceRole | "new" | null>(null);
  const [selected, setSel] = useState<WorkspaceRole | null>(null);
  const [pendingMatrixLeave, setPendingMatrixLeave] = useState<PendingMatrixLeave | null>(null);
  const [saving, setSaving] = useState(false);
  const guardSave = useSubmitGuard();

  // Adjust state during render: a server role change (or leaving the role form) refreshes the
  // local list. `settings.workspaceRoles` is the stable source `useWorkspaceRoles` derives from,
  // so this only re-syncs when the underlying saved settings actually change.
  const [prevRoleSync, setPrevRoleSync] = useState({ source: settings.workspaceRoles, editing });
  if (prevRoleSync.source !== settings.workspaceRoles || prevRoleSync.editing !== editing) {
    setPrevRoleSync({ source: settings.workspaceRoles, editing });
    if (!editing) {
      setRoles(excludeFacultyManagedRoles(loadedRoles));
    }
  }

  const displayRole = selected ?? roles[0] ?? null;
  const canManageDisplayRole =
    !readOnly &&
    Boolean(displayRole) &&
    canManageRole(displayRole?.id) &&
    displayRole?.managedBy !== "faculty_designations";

  const { permDraft, permDirty, togglePermDraft, selectAllDraft, clearAllDraft, resetPermDraft } =
    useRolesPermissionDraft(displayRole);

  const commitRole = async (
    role: WorkspaceRole,
    toastKey: "role" | "permissions",
  ): Promise<void> => {
    if (readOnly) return;
    if (role.managedBy === "faculty_designations") {
      notify.error(t("users.roleLockedByFaculty"));
      return;
    }
    if (!canManageRole(role.id)) {
      notify.error(t("users.errors.cannotModifySuperAdmin"));
      return;
    }
    const normalizedRole: WorkspaceRole = {
      ...role,
      customLabel: role.customLabel?.trim(),
      customDescription: role.customDescription?.trim(),
      permissions: normalizePermissionMap(role.permissions),
    };
    const existingRole = roles.find((workspaceRole) => workspaceRole.id === role.id);
    const updatedRoles = existingRole
      ? roles.map((workspaceRole) =>
          workspaceRole.id === role.id ? normalizedRole : workspaceRole,
        )
      : [...roles, normalizedRole];
    await guardSave(async () => {
      setSaving(true);
      try {
        await saveWorkspaceRoles(updatedRoles);
        setRoles(excludeFacultyManagedRoles(updatedRoles));
        setEdit(null);
        setSel(role);
        if (toastKey === "permissions") {
          notify.success(t("users.permissions.permissionsSaved"), {
            description: t("users.permissions.permissionsSavedDesc", {
              name: workspaceRoleLabel(role, t),
            }),
          });
        } else {
          notify.success(t("users.permissions.roleSaved"), {
            description: t("users.permissions.roleSavedDesc", {
              name: workspaceRoleLabel(normalizedRole, t),
            }),
          });
        }
      } catch (error) {
        const status =
          typeof error === "object" && error !== null && "status" in error
            ? (error as { status?: unknown }).status
            : undefined;
        notify.error(
          status === 409 ? t("users.conflictModified") : t("settings.serverSaveFailed"),
          {
            description:
              status === 409 ? undefined : error instanceof Error ? error.message : String(error),
          },
        );
        // The modal also renders the failure; swallowing it made the form look
        // successfully saved while the settings update had failed.
        throw error;
      } finally {
        setSaving(false);
      }
    });
  };

  const handleSave = async (role: WorkspaceRole): Promise<void> => {
    await commitRole(role, "role");
  };

  const savePermissionDraft = (): void => {
    if (!displayRole || !permDraft || !canManageDisplayRole) return;
    void commitRole(
      { ...displayRole, permissions: structuredClone(permDraft) },
      "permissions",
    ).catch(() => undefined);
  };

  const requestSelectRole = (next: WorkspaceRole): void => {
    if (displayRole?.id === next.id) return;
    if (!permDirty) {
      setSel(next);
      return;
    }
    setPendingMatrixLeave({ type: "select", role: next });
  };

  const requestEditRole = (target: WorkspaceRole | "new"): void => {
    if (readOnly) return;
    if (target !== "new" && !canManageRole(target.id)) {
      return;
    }
    if (!permDirty) {
      setEdit(target);
      return;
    }
    setPendingMatrixLeave({ type: "edit", target });
  };

  const clearPendingMatrixLeave = (): void => {
    setPendingMatrixLeave(null);
  };

  const confirmPendingMatrixLeave = (): void => {
    if (!pendingMatrixLeave) return;
    resetPermDraft();
    if (pendingMatrixLeave.type === "select") {
      setSel(pendingMatrixLeave.role);
    } else {
      setEdit(pendingMatrixLeave.target);
    }
    setPendingMatrixLeave(null);
  };

  const closeRoleForm = (): void => {
    setEdit(null);
  };

  const editTitle = editing
    ? editing === "new"
      ? t("users.permissions.createTitle")
      : t("users.permissions.editTitle", { name: workspaceRoleLabel(editing, t) })
    : "";

  return {
    t,
    readOnly,
    saving,
    isAdmin,
    isSuperAdmin,
    canAccessRolesAndPermissions,
    canManageRole,
    canManageDisplayRole,
    visibleModules,
    roles,
    editing,
    requestSelectRole,
    requestEditRole,
    closeRoleForm,
    pendingMatrixLeave,
    clearPendingMatrixLeave,
    confirmPendingMatrixLeave,
    displayRole,
    permDraft,
    permDirty,
    togglePermDraft: canManageDisplayRole ? togglePermDraft : () => {},
    selectAllDraft: canManageDisplayRole ? selectAllDraft : () => {},
    clearAllDraft: canManageDisplayRole ? clearAllDraft : () => {},
    resetPermDraft,
    handleSave,
    savePermissionDraft,
    editTitle,
  };
}
