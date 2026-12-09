import { randomBytes } from "node:crypto";
import { resolveTenantLoginEmail, type Contact, type TenantUserProfile } from "@mms/contracts";
import {
  findTenantUserByLoginEmail,
  findTenantUserRowById,
  insertTenantUserRow,
} from "@mms/mod-iam/backend/tenant/repository";
import { getContactById } from "@mms/mod-contacts/backend/services";
import { assertPasswordMeetsPolicy } from "../globalSettingsService.js";
import { invalidateTenantRbac } from "../rbacService.js";
import { hashPassword, verifyPassword, DUMMY_PASSWORD_HASH } from "./passwordService.js";
import {
  asAuthUser,
  hydratedEmail,
  requireTenantSubdomain,
  toPublicUser,
  toStoredUser,
  type InactiveAccountReason,
  type PersistedUser,
  type PublicUser,
  type StoredUser,
} from "./userServiceShared.js";
import { getHydratedUsers, getWorkspaceUserRow } from "./userServiceList.js";
import { inactiveAccountReason } from "./userServiceShared.js";
/**
 * Resolves an account for sign-in.
 *
 * `blocked` is true when a row exists but must not authenticate (deleted,
 * suspended, expired temporary role). The login path uses it to spend the same
 * hashing work as an unknown email, so timing cannot reveal which accounts exist.
 */
export interface LoginAccount {
  user?: StoredUser;
  blocked: boolean;
}

export interface ResolveLoginAccountOptions {
  /**
   * Reach an invited account that has not activated yet (status `inactive`).
   *
   * Only the password activation flow sets this. Invited accounts are persisted
   * `inactive` until they set a password, so the strict sign-in lookup never finds
   * them — which silently swallowed the activation code request: the welcome email
   * arrived, the UI advanced to the code step, and no code was ever sent.
   * Suspended/deleted accounts and expired temporary roles stay unreachable.
   */
  allowInvited?: boolean;
}

/**
 * The status/expiry gate for one row, widened only for an invited account when the
 * caller explicitly allows it. An expired temporary role stays blocked: the reset
 * flow signs the user in, so it must not bypass that guard.
 */
function blockingReasonFor(
  user: PersistedUser,
  allowInvited: boolean,
): InactiveAccountReason | null {
  const reason = inactiveAccountReason(user);
  // Widen only the plain non-active status, and only when that status is the
  // invite placeholder: a deleted row or an expired temporary role keeps its own
  // reason and stays blocked.
  if (reason !== "status" || !allowInvited) return reason;
  const status = typeof user.status === "string" ? user.status.trim().toLowerCase() : "";
  return status === "inactive" ? null : reason;
}

export async function resolveLoginAccount(
  email: string,
  workspaceSubdomain: string,
  options: ResolveLoginAccountOptions = {},
): Promise<LoginAccount> {
  const allowInvited = options.allowInvited === true;
  const normalizedIdentifier = email.trim().toLowerCase();
  const normalizedSubdomain = workspaceSubdomain.trim().toLowerCase();
  if (!normalizedIdentifier || !normalizedSubdomain) return { blocked: false };
  const existingByEmail = await findTenantUserByLoginEmail(
    workspaceSubdomain,
    normalizedIdentifier,
  );
  if (existingByEmail) {
    if (blockingReasonFor(existingByEmail, allowInvited)) return { blocked: true };
    // `toStoredUser` (not `asAuthUser`) so an allowed invited row survives the
    // status gate the helper exists to bypass for this flow only.
    const authUser = toStoredUser(existingByEmail);
    if (authUser) return { user: authUser, blocked: false };
  }
  const users = await getHydratedUsers();
  let blocked = Boolean(existingByEmail);
  let usernameFallback: StoredUser | undefined;
  for (const scopeUser of users) {
    const subdomain =
      typeof scopeUser.workspaceSubdomain === "string"
        ? scopeUser.workspaceSubdomain.trim().toLowerCase()
        : "";
    if (subdomain !== normalizedSubdomain) continue;

    const loginEmail = resolveTenantLoginEmail(scopeUser, hydratedEmail(scopeUser));
    const username =
      typeof scopeUser.username === "string" ? scopeUser.username.trim().toLowerCase() : "";
    const matchesEmail = loginEmail === normalizedIdentifier;
    const matchesUsername = Boolean(username && username === normalizedIdentifier);
    if (!matchesEmail && !matchesUsername) continue;
    if (blockingReasonFor(scopeUser, allowInvited)) {
      blocked = true;
      continue;
    }
    const authUser = toStoredUser(scopeUser);
    if (!authUser) continue;
    if (matchesEmail) return { user: authUser, blocked: false };
    if (!usernameFallback) usernameFallback = authUser;
  }
  return usernameFallback ? { user: usernameFallback, blocked: false } : { blocked };
}

export async function findUserByLoginEmailAndWorkspace(
  email: string,
  workspaceSubdomain: string,
): Promise<StoredUser | undefined> {
  return (await resolveLoginAccount(email, workspaceSubdomain)).user;
}

/**
 * Account resolution for the password-reset/activation *request*.
 *
 * Unlike sign-in it must reach an invited (`inactive`) row, otherwise the
 * activation link can never deliver a 6-digit code to a brand-new user. Suspended,
 * deleted, and expired-temporary-role accounts remain unreachable, and the reset
 * itself re-activates the row through `activateInvitedTenantUserRow`.
 */
export async function findPasswordResetAccount(
  email: string,
  workspaceSubdomain: string,
): Promise<StoredUser | undefined> {
  return (await resolveLoginAccount(email, workspaceSubdomain, { allowInvited: true })).user;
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

  const row = await findTenantUserRowById(requireTenantSubdomain(), userId);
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

  await insertTenantUserRow(workspaceSubdomain, {
    ...user,
    contactId: user.contactId != null ? String(user.contactId) : undefined,
  });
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
  let account = await resolveLoginAccount(email, workspaceSubdomain);
  let user = account.user;

  let valid = user ? await verifyPassword(password, user.passwordHash) : false;
  // Unknown email OR an account that exists but cannot sign in (deleted, suspended,
  // expired temporary role): burn the same scrypt work so response timing is uniform.
  // Skipping it for blocked accounts made them measurably faster than unknown ones.
  if (!user) {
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
          account = await resolveLoginAccount(email, workspaceSubdomain);
          user = account.user;
          valid = user ? await verifyPassword(password, user.passwordHash) : false;
        }
      }
    } catch (syncError: unknown) {
      if (process.env.NODE_ENV !== "test") {
        process.stderr.write(
          JSON.stringify({
            level: "warn",
            msg: "Platform superuser sync fallback failed",
            error: syncError instanceof Error ? syncError.message : String(syncError),
          }) + "\n",
        );
      }
    }
  }

  if (!user || !valid) return null;

  return toPublicUser(user);
}
