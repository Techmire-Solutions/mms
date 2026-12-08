import type { UsersRepository } from "../repository/usersRepository.js";
import { getRequestTenant } from "@mms/be-core/http";
import { withTenant } from "@mms/db/context";
import { deleteRefreshTokensForUser } from "../deps.js";
import { hashPassword } from "../deps.js";
import { assertPasswordMeetsPolicy } from "../deps.js";
import { revokeAllUserSessions } from "@mms/be-core/auth/sessionRevocation";
import { broadcastCollection } from "@mms/be-core/realtime";
import { canManageTargetUser } from "@mms/contracts";
import { HttpDomainError } from "@mms/be-core/http/errors";
import { recordUserActivityLog } from "./userActivityLogUseCases.js";

export type UserPasswordResetFailureStage =
  | "load_user"
  | "password_policy"
  | "password_hash"
  | "credential_transaction"
  | "credential_update"
  | "refresh_token_revocation"
  | "activity_log"
  | "session_revocation";

export type UserPasswordResetAuxiliaryStage = "users_broadcast";

export type UserPasswordResetAuxiliaryErrorHandler = (
  stage: UserPasswordResetAuxiliaryStage,
  error: unknown,
) => void;

export class UserPasswordResetError extends Error {
  readonly type = "password_reset_failed";

  constructor(
    readonly passwordResetStage: UserPasswordResetFailureStage,
    cause: unknown,
  ) {
    super(`Password reset failed during ${passwordResetStage}`, { cause });
    this.name = "UserPasswordResetError";
  }
}

export async function runPasswordResetStage<T>(
  stage: UserPasswordResetFailureStage,
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error: unknown) {
    if (error instanceof UserPasswordResetError) throw error;
    const statusCode = (error as { statusCode?: number })?.statusCode;
    if (typeof statusCode === "number" && statusCode < 500) throw error;
    throw new UserPasswordResetError(stage, error);
  }
}

export async function runPasswordResetAuxiliaryStep(
  stage: UserPasswordResetAuxiliaryStage,
  operation: () => Promise<void>,
  onError?: UserPasswordResetAuxiliaryErrorHandler,
): Promise<void> {
  try {
    await operation();
  } catch (error: unknown) {
    onError?.(stage, error);
  }
}

export async function executeUserPasswordReset(
  repo: UsersRepository,
  params: {
    id: string;
    temporaryPassword: string;
    actorRole?: string;
    actorId?: string;
    ip?: string;
    onAuxiliaryError?: UserPasswordResetAuxiliaryErrorHandler;
  },
): Promise<boolean> {
  const {
    id,
    temporaryPassword,
    actorRole,
    actorId = "system",
    ip = "127.0.0.1",
    onAuxiliaryError,
  } = params;

  const tenant = getRequestTenant()?.trim().toLowerCase();
  if (!tenant) {
    throw new HttpDomainError(400, "tenant_context_required", "Tenant context required");
  }
  if (!actorRole?.trim()) {
    throw new HttpDomainError(403, "forbidden", "Actor role is required");
  }

  // Tenant-scoped lookup: the workspace predicate is enforced in SQL, so a
  // foreign user id can never resolve here.
  const existing = await runPasswordResetStage("load_user", () =>
    repo.findTenantUserRowById(tenant, id),
  );
  if (!existing || existing.deletedAt) {
    return false;
  }

  if (!canManageTargetUser(actorRole, existing.role)) {
    throw new HttpDomainError(
      403,
      "forbidden_super_admin_mutation",
      "Cannot reset password of a Super Admin user account",
    );
  }

  await runPasswordResetStage("password_policy", () =>
    assertPasswordMeetsPolicy(temporaryPassword),
  );
  const passwordHash = await runPasswordResetStage("password_hash", () =>
    hashPassword(temporaryPassword),
  );
  const updated = await runPasswordResetStage("credential_transaction", () =>
    withTenant(tenant, async (tx) => {
      const passwordUpdated = await runPasswordResetStage("credential_update", () =>
        repo.resetTenantUserPasswordRow(tenant, id, passwordHash),
      );
      if (!passwordUpdated) return false;

      // Keep the credential update, refresh-token revocation and the audit row in
      // ONE transaction: a reset can never commit without its audit trail.
      await runPasswordResetStage("refresh_token_revocation", () => deleteRefreshTokensForUser(id));
      await runPasswordResetStage("activity_log", () =>
        recordUserActivityLog(
          repo,
          tenant,
          actorId,
          "update",
          `Reset password for user ${existing.name || id}`,
          ip,
          { targetUserId: id, changedFields: ["passwordHash"] },
          tx,
        ),
      );
      return true;
    }),
  );
  if (!updated) return false;

  await runPasswordResetStage("session_revocation", () => revokeAllUserSessions(id));
  await runPasswordResetAuxiliaryStep(
    "users_broadcast",
    () => broadcastCollection("users"),
    onAuxiliaryError,
  );
  return true;
}
