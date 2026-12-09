import {
  isTemporaryRoleExpired,
  resolveTenantLoginEmail,
  type ContactLike,
  type StoredTenantUser,
  type User,
} from "@mms/contracts";
import { getRequestTenant } from "../../lib/tenantContext.js";
import {
  listTenantUsersByWorkspace,
  type TenantUserRow,
} from "@mms/mod-iam/backend/tenant/repository";
import { loadContactsByIds } from "@mms/mod-contacts/backend/services";

/** Auth-capable user with credentials resolved for login and session. */
export interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: string;
  workspaceSubdomain: string;
  passwordHash: string;
  createdAt: string;
  contactId?: string | number;
  loginEmail: string;
  emailVerifiedAt?: string;
  mustChangePassword?: boolean;
}

export type PublicUser = User;

/** Public user shape — no password hash. */
export type PersistedUser = StoredTenantUser & Record<string, unknown>;

export function requireTenantSubdomain(): string {
  const tenant = getRequestTenant();
  if (!tenant) {
    throw new Error("Tenant context is required for workspace user operations");
  }
  return tenant.trim().toLowerCase();
}

export async function getContactsForUsers(users: PersistedUser[]): Promise<ContactLike[]> {
  const ids = [
    ...new Set(
      users
        .map((user) => user.contactId)
        .filter((id): id is string | number => id != null && id !== "")
        .map(String),
    ),
  ];
  if (ids.length === 0) return [];
  const raw = await loadContactsByIds(ids);
  return raw as ContactLike[];
}

export async function getRawUsers(options?: {
  includeDeleted?: boolean;
}): Promise<PersistedUser[]> {
  const subdomain = requireTenantSubdomain();
  // `listTenantUsersByWorkspace` defaults to its hard row ceiling and throws above
  // it rather than truncating, so this never returns a silently short list.
  const fromTable = await listTenantUsersByWorkspace(subdomain, {
    includeDeleted: options?.includeDeleted === true,
  });
  return fromTable as PersistedUser[];
}

export function hydratedEmail(user: PersistedUser): string {
  return typeof user.email === "string" ? user.email : "";
}

/**
 * Why an account that resolves to a row still cannot sign in.
 *
 * The login route needs to spend the same password-hashing time whether an email
 * is unknown or belongs to a disabled account, otherwise response timing tells an
 * attacker which addresses exist. `blocked` carries that decision past the point
 * where the row is no longer handed back as an auth user.
 */
export type InactiveAccountReason = "deleted" | "status" | "temporary_role_expired";

export function inactiveAccountReason(
  user: PersistedUser,
  now: Date = new Date(),
): InactiveAccountReason | null {
  if (user.deletedAt) return "deleted";
  if (
    typeof user.status === "string" &&
    user.status.trim() &&
    user.status.trim().toLowerCase() !== "active"
  ) {
    return "status";
  }
  // A temporary role that has already ended must not authenticate. The expiry
  // sweep withdraws the role and revokes sessions, but a sign-in can land in the
  // window between the expiry instant and the next sweep tick.
  if (isTemporaryRoleExpired((user as Record<string, unknown>).roleExpiry, now)) {
    return "temporary_role_expired";
  }
  return null;
}

/**
 * Builds the auth-shaped user without judging whether it may sign in.
 *
 * Invite activation must reach an `inactive` row to send its first password code;
 * sign-in goes through {@link asAuthUser}, which applies the status/expiry gate.
 */
export function toStoredUser(user: PersistedUser): StoredUser | null {
  const loginEmail = resolveTenantLoginEmail(user, hydratedEmail(user));
  const workspaceSubdomain =
    typeof user.workspaceSubdomain === "string" ? user.workspaceSubdomain.trim() : "";
  const passwordHash = typeof user.passwordHash === "string" ? user.passwordHash : "";
  if (!loginEmail || !workspaceSubdomain || !passwordHash) return null;

  return {
    id: user.id,
    email: loginEmail,
    loginEmail,
    name: typeof user.name === "string" ? user.name : "",
    role: typeof user.role === "string" ? user.role : "assistant_teacher",
    workspaceSubdomain,
    passwordHash,
    createdAt: typeof user.createdAt === "string" ? user.createdAt : new Date().toISOString(),
    contactId: user.contactId,
    emailVerifiedAt: typeof user.emailVerifiedAt === "string" ? user.emailVerifiedAt : undefined,
    mustChangePassword: user.mustChangePassword === true,
  };
}

export function asAuthUser(user: PersistedUser): StoredUser | null {
  if (inactiveAccountReason(user)) return null;
  return toStoredUser(user);
}

export function toPublicUser(authUser: StoredUser): PublicUser {
  return {
    id: authUser.id,
    email: authUser.loginEmail,
    loginEmail: authUser.loginEmail,
    name: authUser.name,
    role: authUser.role,
    workspaceSubdomain: authUser.workspaceSubdomain,
    contactId: authUser.contactId,
    emailVerifiedAt: authUser.emailVerifiedAt,
    mustChangePassword: authUser.mustChangePassword === true,
  };
}

export type { TenantUserRow };
