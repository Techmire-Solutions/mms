import React, { useEffect } from "react";
import { Shield, Lock } from "lucide-react";
import { workspaceRoleLabel } from "@mms/contracts";
import { Button } from "@mms/ui";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";

import { PermissionMatrix } from "./PermissionMatrix";
import { RoleFormModal } from "./RoleFormModal";
import { RolesListSidebar } from "./RolesListSidebar";
import { useRolesPermissionsController } from "../hooks/useRolesPermissionsController";
import { Badge } from "@mms/ui";

export interface RolesPermissionsProps {
  readOnly?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onRegisterDiscard?: (discard: () => void) => void;
}

export function RolesPermissions({
  readOnly = false,
  onDirtyChange,
  onRegisterDiscard,
}: RolesPermissionsProps = {}): React.JSX.Element {
  const {
    t,
    saving,
    isAdmin,
    isSuperAdmin,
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
    togglePermDraft,
    selectAllDraft,
    clearAllDraft,
    resetPermDraft,
    handleSave,
    savePermissionDraft,
    editTitle,
  } = useRolesPermissionsController({ readOnly });

  useEffect(() => {
    onDirtyChange?.(readOnly ? false : permDirty);
  }, [permDirty, readOnly, onDirtyChange]);

  useEffect(() => {
    onRegisterDiscard?.(resetPermDraft);
    return () => {
      onDirtyChange?.(false);
    };
  }, [onRegisterDiscard, resetPermDraft, onDirtyChange]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <RolesListSidebar
          roles={roles}
          displayRole={displayRole}
          isAdmin={isAdmin && !readOnly}
          requestSelectRole={requestSelectRole}
          requestEditRole={requestEditRole}
          t={t}
        />

        <div className="space-y-3 lg:col-span-2">
          {displayRole && permDraft ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-primary" />
                  <p className="text-sm font-bold text-foreground">
                    {t("users.permissions.matrixTitle", {
                      name: workspaceRoleLabel(displayRole, t),
                    })}
                  </p>
                  {displayRole.isSystem ? (
                    <Lock className="h-3 w-3 text-muted-foreground" aria-hidden />
                  ) : null}
                  {displayRole.id === "super_admin" && !isSuperAdmin ? (
                    <Badge as="span" tone="primary" size="sm">
                      {t("users.permissions.superAdminProtectedBadge")}
                    </Badge>
                  ) : null}
                </div>
                {canManageDisplayRole && !readOnly ? (
                  <div className="flex items-center gap-2">
                    {permDirty ? (
                      <Badge as="span" tone="warning" size="sm">
                        {t("users.permissions.unsaved")}
                      </Badge>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!permDirty || saving}
                      onClick={resetPermDraft}
                    >
                      {t("users.permissions.resetPermissions")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!permDirty || saving}
                      loading={saving}
                      onClick={savePermissionDraft}
                    >
                      {t("users.permissions.savePermissions")}
                    </Button>
                  </div>
                ) : null}
              </div>
              {canManageDisplayRole && !readOnly ? (
                <p className="text-xs text-muted-foreground">{t("users.permissions.editHint")}</p>
              ) : displayRole.id === "super_admin" ? (
                <p className="text-xs text-muted-foreground">
                  {t("users.permissions.superAdminProtected")}
                </p>
              ) : null}
              <PermissionMatrix
                modules={visibleModules}
                perms={permDraft}
                readOnly={readOnly || !canManageDisplayRole}
                onToggle={togglePermDraft}
                onSelectAll={selectAllDraft}
                onClearAll={clearAllDraft}
              />
            </>
          ) : null}
        </div>
      </div>

      {!readOnly ? (
        <RoleFormModal
          open={!!editing}
          onClose={closeRoleForm}
          title={editTitle}
          role={editing === "new" ? null : editing}
          visibleModules={visibleModules}
          existingRoles={roles}
          onSave={handleSave}
        />
      ) : null}

      <ConfirmAlertDialog
        open={pendingMatrixLeave !== null}
        onOpenChange={(open) => {
          if (!open) clearPendingMatrixLeave();
        }}
        title={t("settings.unsavedChanges")}
        description={t("users.permissions.discardUnsavedMatrixConfirm")}
        confirmLabel={t("common.yes")}
        cancelLabel={t("common.cancel")}
        destructive
        onConfirm={confirmPendingMatrixLeave}
      />
    </div>
  );
}
