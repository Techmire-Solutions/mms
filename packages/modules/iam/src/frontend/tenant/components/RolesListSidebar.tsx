import React from "react";
import { Plus, Pencil } from "lucide-react";
import { workspaceRoleDescription, workspaceRoleLabel, type WorkspaceRole } from "@mms/contracts";
import { Button } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { UserRoleBadge } from "./UserBadges";

import type { TranslationFunction } from "@mms/fe-core/i18n";
import { Badge } from "@mms/ui";

export interface RolesListSidebarProps {
  roles: WorkspaceRole[];
  displayRole: WorkspaceRole | null;
  isAdmin: boolean;
  requestSelectRole: (role: WorkspaceRole) => void;
  requestEditRole: (role: WorkspaceRole | "new") => void;
  t: TranslationFunction;
}

export function RolesListSidebar({
  roles,
  displayRole,
  isAdmin,
  requestSelectRole,
  requestEditRole,
  t,
}: RolesListSidebarProps): React.JSX.Element {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-foreground">{t("users.permissions.rolesTitle")}</p>
        {isAdmin ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 px-2 text-xs"
            onClick={() => requestEditRole("new")}
          >
            <Plus className="me-1 h-3 w-3" />
            {t("users.permissions.addRole")}
          </Button>
        ) : null}
      </div>
      {roles.length === 0 ? (
        <EmptyState variant="dashed" title={t("users.permissions.emptyRoles")} compact />
      ) : null}
      {roles.map((workspaceRole) => (
        <div
          key={workspaceRole.id}
          className={`w-full rounded-xl border-2 p-3 text-start transition-all ${
            displayRole?.id === workspaceRole.id
              ? "border-primary bg-primary/5"
              : "border-border bg-card hover:border-primary/40"
          }`}
        >
          <div className="flex min-w-0 items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              aria-pressed={displayRole?.id === workspaceRole.id}
              onClick={() => requestSelectRole(workspaceRole)}
              className="h-auto min-w-0 flex-1 cursor-pointer justify-start whitespace-normal rounded-lg px-0 py-0 text-start font-normal shadow-none hover:bg-transparent active:scale-100 active:bg-transparent"
            >
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  {workspaceRole.isSystem ? (
                    <UserRoleBadge roleId={workspaceRole.id} />
                  ) : (
                    <Badge as="span" tone={workspaceRole.badgeVariant} size="sm">
                      {workspaceRoleLabel(workspaceRole, t)}
                    </Badge>
                  )}
                  {workspaceRole.isSystem ? (
                    <Badge as="span" tone="muted" size="sm">
                      {t("users.permissions.systemBadge")}
                    </Badge>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {workspaceRoleDescription(workspaceRole, t)}
                </span>
              </span>
            </Button>
            {!workspaceRole.isSystem && isAdmin ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => requestEditRole(workspaceRole)}
                className="shrink-0 rounded text-muted-foreground transition-colors hover:text-primary shadow-none hover:bg-transparent"
                aria-label={t("users.permissions.editRoleDetails", {
                  name: workspaceRoleLabel(workspaceRole, t),
                })}
              >
                <Pencil className="h-3 w-3" />
              </Button>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
