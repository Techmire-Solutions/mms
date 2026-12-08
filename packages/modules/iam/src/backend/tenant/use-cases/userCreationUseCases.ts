import { randomBytes } from "node:crypto";
import {
  buildTenantUserInitialCredential,
  resolveTenantUserSetup,
} from "./userCreationCredentials.js";
import type { UsersRepository } from "../repository/usersRepository.js";
import { requireTenant } from "@mms/be-core/http";
import { withTenant } from "@mms/db/context";
import { broadcastCollection } from "@mms/be-core/realtime";
import { getHydratedUsers } from "../deps.js";
import { invalidateTenantRbac } from "../deps.js";
import { type PersistedUser } from "../deps.js";
import { sendTenantWelcomeEmail } from "../deps.js";
import { loadContactsByIds } from "../deps.js";
import { HttpDomainError, isUniqueViolation } from "@mms/be-core/http/errors";
import { resolveFacultyContactRoleAssignment } from "../deps.js";
import { upsertFacultyManagedWorkspaceRole } from "../deps.js";
import {
  type WorkspaceUser,
  type CreateWorkspaceUserInput,
  type InviteWorkspaceUserInput,
  createContactLookupMap,
  hydrateWorkspaceUserProfile,
  normalizeAssignableRoleId,
  normalizeWorkspaceUser,
  canAssignRole,
  isPlatformManagedRole,
  getDisplayName,
  getPrimaryEmail,
  getPrimaryPhone,
  todayISO,
  computeUserInitials,
} from "@mms/contracts";
import { recordUserActivityLog } from "./userActivityLogUseCases.js";
import { assertFacultyRoleAllowed } from "./userFacultyRoleGuard.js";
import { resolveUserCustomFieldValues } from "../lib/userCustomFieldValues.js";
import { resolveTemporaryRoleAssignment } from "../lib/temporaryRole.js";

export { assertFacultyRoleAllowed };

/** Dev-only fallback when a route handler couldn't resolve a trusted request origin. */
const DEFAULT_INVITE_ORIGIN = process.env.PLATFORM_APP_URL?.trim() || "http://localhost:5173";

export async function createWorkspaceUserHelper(
  repo: UsersRepository,
  input: (CreateWorkspaceUserInput | WorkspaceUser) & Record<string, unknown>,
  actorId: string,
  actorRole?: string,
  ip = "127.0.0.1",
  origin?: string,
  _loadWorkspaceUsers?: () => Promise<WorkspaceUser[]>,
): Promise<{ user: WorkspaceUser; inviteEmailSent?: boolean; inviteEmailError?: string }> {
  if (!actorRole?.trim()) {
    throw new HttpDomainError(403, "forbidden", "Actor role is required");
  }
  const tenant = requireTenant();
  const claimedTenant =
    (typeof input.workspaceSubdomain === "string" && input.workspaceSubdomain.trim()) ||
    (typeof input.tenantId === "string" && input.tenantId.trim()) ||
    (typeof input.workspaceId === "string" && input.workspaceId.trim()) ||
    "";
  if (claimedTenant && claimedTenant.toLowerCase() !== tenant.toLowerCase()) {
    throw new HttpDomainError(
      403,
      "cross_workspace_forbidden",
      "Cannot create a user in another workspace",
    );
  }

  const setup = resolveTenantUserSetup(input);
  const { setupMethod } = setup;

  const rawUsername = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
  let name = String(input.name || "").trim();
  let email = String(input.email || rawUsername || "")
    .trim()
    .toLowerCase();
  let phone = String(input.phone || "").trim();
  const contactId = input.contactId;
  let effectiveRole = normalizeAssignableRoleId(input.role) || input.role;
  let roleSource: "faculty_designations" | "manual" = "manual";
  let loadedContactMap: ReturnType<typeof createContactLookupMap> | undefined;

  if (contactId != null && contactId !== "") {
    const contacts = await loadContactsByIds([String(contactId)]);
    const c = contacts[0];
    if (!c || c.deletedAt) {
      throw new HttpDomainError(
        400,
        "validation_error",
        "Selected contact was not found or is archived",
      );
    }
    loadedContactMap = createContactLookupMap(contacts);
    name = name || getDisplayName(c);
    email = email || (getPrimaryEmail(c) || "").toLowerCase();
    phone = phone || getPrimaryPhone(c) || "";

    const assignment = await resolveFacultyContactRoleAssignment(tenant, String(contactId));
    if (assignment && assignment.kind !== "none" && assignment.roleId) {
      if (assignment.kind === "composite" && assignment.composite) {
        await upsertFacultyManagedWorkspaceRole(tenant, assignment.composite);
      }
      effectiveRole = assignment.roleId;
      roleSource = "faculty_designations";
      if (!canAssignRole(actorRole, effectiveRole)) {
        throw new HttpDomainError(
          403,
          "forbidden_super_admin_assignment",
          "Only Super Admin can assign the Super Admin role",
        );
      }
    }
  }

  if (isPlatformManagedRole(effectiveRole)) {
    throw new HttpDomainError(
      403,
      "platform_managed_role",
      "The Super Admin role can only be assigned from the platform console",
    );
  }

  if (!canAssignRole(actorRole, effectiveRole)) {
    throw new HttpDomainError(
      403,
      "forbidden_super_admin_assignment",
      "Only Super Admin can assign the Super Admin role",
    );
  }

  await assertFacultyRoleAllowed(
    tenant,
    contactId != null ? String(contactId) : undefined,
    effectiveRole,
  );

  if (!email) {
    throw new HttpDomainError(400, "validation_error", "User email is required");
  }

  const existingByEmail =
    typeof repo.findTenantUserByLoginEmail === "function"
      ? await repo.findTenantUserByLoginEmail(tenant, email)
      : (await getHydratedUsers()).find(
          (u) => u.loginEmail?.toLowerCase() === email || u.email?.toLowerCase() === email,
        );
  if (existingByEmail) {
    throw new HttpDomainError(
      400,
      "duplicate_user_email",
      `User with email "${email}" already exists`,
    );
  }

  const credential = await buildTenantUserInitialCredential(setup);

  // Setup custom-field values are validated against the tenant field registry and
  // stored in `profile_json`, which is where the read projection already looks for
  // them. A `null` on create means "not provided", so it is not persisted.
  const customFieldValues = await resolveUserCustomFieldValues(
    (input as { customFields?: unknown }).customFields,
  );
  const initialCustomFields = Object.fromEntries(
    Object.entries(customFieldValues).filter(([, value]) => value !== null),
  );

  // A temporary role must carry a future expiry; the marker is persisted so the
  // expiry sweep can withdraw the role exactly once (see userRoleExpiryUseCases).
  const temporaryRole = resolveTemporaryRoleAssignment({
    temporaryRole: (input as { temporaryRole?: unknown }).temporaryRole,
    roleExpiry: (input as { roleExpiry?: unknown }).roleExpiry,
  });

  const resolvedStatus =
    setupMethod === "invite" ? "inactive" : input.status === "suspended" ? "suspended" : "active";

  // Server-authoritative ID only — never accept a client-supplied `id` on create.
  const userId = randomBytes(8).toString("hex");
  const userRecord: PersistedUser = {
    ...initialCustomFields,
    id: userId,
    contactId: contactId != null && contactId !== "" ? String(contactId) : undefined,
    name: name || email,
    email,
    loginEmail: email,
    ...(rawUsername ? { username: rawUsername } : {}),
    phone,
    role: effectiveRole,
    roleSource,
    status: resolvedStatus,
    twoFactorEnabled: input.twoFactorEnabled ?? false,
    lastLogin: "",
    createdDate: todayISO(),
    createdAt: new Date().toISOString(),
    failedLoginAttempts: 0,
    activeSessions: 0,
    avatarInitials: computeUserInitials(name || email),
    passwordHash: credential.passwordHash,
    mustChangePassword: credential.mustChangePassword,
    // An administrator who sets the password directly has vouched for the address:
    // mark it verified so the login verification gate cannot block the first sign-in.
    ...(credential.emailVerifiedAt ? { emailVerifiedAt: credential.emailVerifiedAt } : {}),
    workspaceSubdomain: tenant,
    // Server-owned markers last: a validated custom field can never shadow them.
    ...(temporaryRole ?? {}),
  };

  try {
    // The insert and its audit row commit together: a workspace user cannot exist
    // without the creation event recorded against it.
    await withTenant(tenant, async (tx) => {
      await repo.insertTenantUserRow(tenant, userRecord);
      await recordUserActivityLog(
        repo,
        tenant,
        actorId,
        "create",
        `Created user ${name} (${email}) with role ${effectiveRole}`,
        ip,
        { targetUserId: userId, changedFields: ["role", "status"] },
        tx,
      );
    });
  } catch (err: unknown) {
    if (isUniqueViolation(err)) {
      throw new HttpDomainError(
        400,
        "duplicate_user_email",
        `User with email "${email}" already exists`,
      );
    }
    throw err;
  }
  await invalidateTenantRbac(tenant);
  await broadcastCollection("users");

  const created = loadedContactMap
    ? normalizeWorkspaceUser(
        hydrateWorkspaceUserProfile(userRecord, loadedContactMap) as Partial<WorkspaceUser>,
      )
    : normalizeWorkspaceUser(userRecord);

  let inviteEmailSent: boolean | undefined;
  let inviteEmailError: string | undefined;
  if (setupMethod === "invite" && (input as { sendEmail?: boolean }).sendEmail !== false) {
    try {
      const dispatch = await sendTenantWelcomeEmail({
        workspaceSubdomain: tenant,
        email,
        name: name || email,
        origin: origin ?? DEFAULT_INVITE_ORIGIN,
        phone: phone || (input as { phone?: string }).phone,
      });
      inviteEmailSent = dispatch.sent;
      inviteEmailError = dispatch.error;
    } catch (inviteError: unknown) {
      inviteEmailSent = false;
      inviteEmailError =
        inviteError instanceof Error ? inviteError.message : "The invite email could not be sent.";
    }
  }

  return { user: created, inviteEmailSent, inviteEmailError };
}

export async function inviteWorkspaceUserHelper(
  createFn: (
    input: (CreateWorkspaceUserInput | WorkspaceUser) & Record<string, unknown>,
    actorId: string,
    actorRole?: string,
    ip?: string,
    origin?: string,
  ) => Promise<{ user: WorkspaceUser; inviteEmailSent?: boolean; inviteEmailError?: string }>,
  input: InviteWorkspaceUserInput,
  actorId: string,
  actorRole?: string,
  ip = "127.0.0.1",
  origin?: string,
): Promise<{ user: WorkspaceUser; inviteEmailSent?: boolean; inviteEmailError?: string }> {
  return createFn(
    {
      ...input,
      status: input.status ?? "inactive",
      setupMethod: "invite",
      twoFactorEnabled: false,
    },
    actorId,
    actorRole,
    ip,
    origin,
  );
}
