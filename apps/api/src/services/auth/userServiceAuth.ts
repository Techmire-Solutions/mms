import { randomBytes } from "node:crypto";
import { resolveTenantLoginEmail, type Contact, type TenantUserProfile } from "@mms/contracts";
import { getContactById } from "@mms/mod-contacts/backend/services";
import { assertPasswordMeetsPolicy } from "../globalSettingsService.js";
import { invalidateTenantRbac } from "../rbacService.js";
import { hashPassword, verifyPassword, DUMMY_PASSWORD_HASH } from "./passwordService.js";
import {
  asAuthUser,
  getRawUsers,
  hydratedEmail,
  toPublicUser,
  type PersistedUser,
  type PublicUser,
  type StoredUser,
} from "./userServiceShared.js";
import { getHydratedUsers, getWorkspaceUserRow, saveUsers } from "./userServiceList.js";
export async function findUserByLoginEmailAndWorkspace(
  email: string,
  workspaceSubdomain: string,
): Promise<StoredUser | undefined> {
  const normalizedIdentifier = email.trim().toLowerCase();
  const normalizedSubdomain = workspaceSubdomain.trim().toLowerCase();
  if (!normalizedIdentifier || !normalizedSubdomain) return undefined;
  const users = await getHydratedUsers();

  let usernameFallback: StoredUser | undefined;
  for (const user of users) {
    const subdomain =
      typeof user.workspaceSubdomain === "string"
        ? user.workspaceSubdomain.trim().toLowerCase()
        : "";
    if (subdomain !== normalizedSubdomain) continue;

    const loginEmail = resolveTenantLoginEmail(user, hydratedEmail(user));
    if (loginEmail === normalizedIdentifier) {
      const authUser = asAuthUser(user);
      if (authUser) return authUser;
    }

    const username = typeof user.username === "string" ? user.username.trim().toLowerCase() : "";
    if (!usernameFallback && username && username === normalizedIdentifier) {
      const authUser = asAuthUser(user);
      if (authUser) usernameFallback = authUser;
    }
  }

  return usernameFallback;
}

async function findUserById(id: string): Promise<StoredUser | undefined> {
  const users = await getHydratedUsers();
  const user = users.find((entry) => entry.id === id);
  if (!user) return undefined;
  return asAuthUser(user) ?? undefined;
}

export async function getPublicUserById(id: string): Promise<PublicUser | null> {
  const user = await findUserById(id);
  if (!user) return null;
  return toPublicUser(user);
}

export async function getTenantUserProfile(userId: string): Promise<TenantUserProfile | null> {
  const hydrated = await getWorkspaceUserRow(userId);
  if (!hydrated) return null;
  const authUser = asAuthUser(hydrated);
  if (!authUser) return null;

  let contact: Contact | null = null;
  if (hydrated.contactId != null && hydrated.contactId !== "") {
    contact = await getContactById(String(hydrated.contactId));
  }

  const raw = await getRawUsers();
  const row = raw.find((rawUser) => rawUser.id === userId);
  const pendingLoginEmail =
    typeof row?.pendingLoginEmail === "string" ? row.pendingLoginEmail : undefined;

  return {
    id: authUser.id,
    loginEmail: authUser.loginEmail,
    emailVerifiedAt: authUser.emailVerifiedAt,
    name: authUser.name,
    role: authUser.role,
    workspaceSubdomain: authUser.workspaceSubdomain,
    contactId: authUser.contactId,
    contact,
    pendingLoginEmail,
  };
}

/**
 * Creates and persists a new user account for a workspace.
 * Throws if the login email is already registered on the same subdomain.
 */
export async function createUser(
  email: string,
  name: string,
  password: string,
  role: string,
  workspaceSubdomain: string,
  options?: {
    emailVerified?: boolean;
    contactId?: string | number;
    mustChangePassword?: boolean;
    /** Caller already validated the password (e.g. a generated random fallback). */
    passwordPolicyChecked?: boolean;
  },
): Promise<PublicUser> {
  const loginEmail = email.trim().toLowerCase();
  if (await findUserByLoginEmailAndWorkspace(loginEmail, workspaceSubdomain)) {
    throw new Error(`User with email "${loginEmail}" already exists for this workspace.`);
  }

  // Enforce the workspace password policy at the boundary unless the caller opted
  // out (the workspace-onboarding random fallback is force-reset on first login).
  if (options?.passwordPolicyChecked !== true) {
    await assertPasswordMeetsPolicy(password);
  }

  const passwordHash = await hashPassword(password);
  const user: PersistedUser = {
    id: randomBytes(8).toString("hex"),
    loginEmail,
    emailVerifiedAt: options?.emailVerified === false ? undefined : new Date().toISOString(),
    name,
    role,
    workspaceSubdomain,
    passwordHash,
    mustChangePassword: options?.mustChangePassword === true,
    createdAt: new Date().toISOString(),
    contactId: options?.contactId,
  };

  const users = await getRawUsers();
  users.push(user);
  await saveUsers(users);
  await invalidateTenantRbac(workspaceSubdomain);

  const authUser = asAuthUser(user);
  if (!authUser) {
    throw new Error("Failed to create auth user record.");
  }
  return toPublicUser(authUser);
}

/**
 * Validates credentials for a tenant subdomain and returns the public user profile if correct.
 */
export async function validateCredentials(
  email: string,
  password: string,
  workspaceSubdomain: string,
): Promise<PublicUser | null> {
  let user = await findUserByLoginEmailAndWorkspace(email, workspaceSubdomain);

  let valid = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user) {
    // Unknown account: run the same scrypt work so response timing is uniform.
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
  }
  if (!user || !valid) {
    // Self-healing: if login email matches platform superuser, check platform credentials & sync
    try {
      const { findActivePlatformSuperUser, syncPlatformSuperUserToTenant } =
        await import("@mms/mod-platform/backend/platform/services");
      const superUser = await findActivePlatformSuperUser();
      if (superUser && superUser.email.trim().toLowerCase() === email.trim().toLowerCase()) {
        const validSuper = await verifyPassword(password, superUser.passwordHash);
        if (validSuper) {
          await syncPlatformSuperUserToTenant(workspaceSubdomain, superUser);
          await invalidateTenantRbac(workspaceSubdomain);
          user = await findUserByLoginEmailAndWorkspace(email, workspaceSubdomain);
          valid = user ? await verifyPassword(password, user.passwordHash) : false;
        }
      }
    } catch {
      // Degrades gracefully in unit tests without database connection
    }
  }

  if (!user || !valid) return null;

  return toPublicUser(user);
}
