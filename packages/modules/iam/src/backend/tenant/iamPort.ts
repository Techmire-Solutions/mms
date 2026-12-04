import { DEFAULT_WORKSPACE_ROLES, type WorkspaceRole } from "@mms/contracts";
import { getRequestTenant, runWithTenant } from "@mms/be-core/http";
import type { IamTenantContext } from "../../shared/types.js";
import type { TenantIamPort } from "../ports.js";
import { usersUseCases } from "./use-cases/usersUseCases.js";
import { getTenantUsersSettings } from "./services/usersSettingsService.js";

function withIamTenantScope<T>(ctx: IamTenantContext, fn: () => Promise<T>): Promise<T> {
  const target = ctx.tenantId.trim().toLowerCase();
  if (getRequestTenant() === target) return fn();
  return runWithTenant(target, fn);
}

/** In-module tenant IAM port backed by the moved users use-cases. */
export function createTenantIamPort(): TenantIamPort {
  return {
    listMembers: (ctx: IamTenantContext, query) =>
      withIamTenantScope(ctx, () =>
        usersUseCases.loadUsersPage(query as Parameters<typeof usersUseCases.loadUsersPage>[0]),
      ),
    inviteMember: (ctx, input) =>
      withIamTenantScope(ctx, () =>
        usersUseCases.inviteWorkspaceUser(
          input,
          String(ctx.actor.id),
          ctx.actor.role,
          ctx.ip,
          ctx.origin,
        ),
      ),
    createMember: (ctx, input) =>
      withIamTenantScope(ctx, () =>
        usersUseCases.createWorkspaceUser(
          input,
          String(ctx.actor.id),
          ctx.actor.role,
          ctx.ip,
          ctx.origin,
        ),
      ),
    updateMember: (ctx, id, input) =>
      withIamTenantScope(ctx, () =>
        usersUseCases.updateWorkspaceUser(id, input, String(ctx.actor.id), ctx.actor.role, ctx.ip),
      ),
    removeMember: (ctx, id) =>
      withIamTenantScope(ctx, () =>
        usersUseCases.deleteUserById(id, String(ctx.actor.id), ctx.actor.role, ctx.ip),
      ),
    restoreMember: (ctx, id) =>
      withIamTenantScope(ctx, () =>
        usersUseCases.restoreUserById(id, ctx.actor.role, String(ctx.actor.id), ctx.ip),
      ),
    resetMemberPassword: (ctx, id, temporaryPassword) =>
      withIamTenantScope(ctx, () =>
        usersUseCases.resetUserPasswordById(
          id,
          temporaryPassword,
          ctx.actor.role,
          String(ctx.actor.id),
          ctx.ip,
        ),
      ),
    loadMembers: (ctx) =>
      withIamTenantScope(ctx, async () => {
        const users = await usersUseCases.loadWorkspaceUsers();
        return users.map((user) => ({
          id: String(user.id),
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status ?? "active",
          contactId: user.contactId,
          deletedAt: user.deletedAt ?? null,
        }));
      }),
    listRoles: (ctx): Promise<WorkspaceRole[]> =>
      withIamTenantScope(ctx, async () => {
        const settings = await getTenantUsersSettings();
        return settings.workspaceRoles ?? [...DEFAULT_WORKSPACE_ROLES];
      }),
  };
}
