import { type Contact } from "@mms/contracts";
import {
  findTenantUserByLoginEmail,
  findTenantUserRowById,
  updateTenantUserRowById,
} from "@mms/mod-iam/backend/tenant/repository";
import { updateContactById } from "@mms/mod-contacts/backend/services";
import { assertPasswordMeetsPolicy } from "../globalSettingsService.js";
import { hashPassword, verifyPassword } from "./passwordService.js";
import { getRawUsers, requireTenantSubdomain, type PublicUser } from "./userServiceShared.js";
import { getLinkedContactId } from "./userServiceList.js";
import { getPublicUserById } from "./userServiceAuth.js";

export async function verifyUserPassword(userId: string, password: string): Promise<boolean> {
  const row = await findTenantUserRowById(requireTenantSubdomain(), userId);
  if (row?.deletedAt) return false;
  const passwordHash = typeof row?.passwordHash === "string" ? row.passwordHash : "";
  if (!passwordHash) {
    const users = await getRawUsers();
    const legacy = users.find((u) => u.id === userId);
    const legacyHash = typeof legacy?.passwordHash === "string" ? legacy.passwordHash : "";
    if (!legacyHash) return false;
    return verifyPassword(password, legacyHash);
  }
  return verifyPassword(password, passwordHash);
}

export async function changeTenantUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const tenant = requireTenantSubdomain();
  const row = await findTenantUserRowById(tenant, userId);
  if (!row || row.deletedAt) throw new Error("User not found");

  const passwordHash = typeof row.passwordHash === "string" ? row.passwordHash : "";
  if (!passwordHash || !(await verifyPassword(currentPassword, passwordHash))) {
    const err = new Error("Current password is incorrect") as Error & {
      statusCode?: number;
      type?: string;
    };
    err.statusCode = 401;
    err.type = "invalid_credentials";
    throw err;
  }

  await assertPasswordMeetsPolicy(newPassword);
  const nextHash = await hashPassword(newPassword);
  const res = await updateTenantUserRowById(tenant, userId, {
    passwordHash: nextHash,
    mustChangePassword: false,
  });
  if (res.status !== "updated") throw new Error("User not found");
}

export async function setTenantLoginEmail(
  userId: string,
  loginEmail: string,
): Promise<PublicUser | null> {
  const tenant = requireTenantSubdomain();
  const normalized = loginEmail.trim().toLowerCase();
  const existing = await findTenantUserRowById(tenant, userId);
  if (!existing || existing.deletedAt) return null;

  const conflictRow = await findTenantUserByLoginEmail(tenant, normalized);
  if (conflictRow && conflictRow.id !== userId) {
    const err = new Error("Login email is already in use") as Error & {
      statusCode?: number;
      type?: string;
    };
    err.statusCode = 409;
    err.type = "conflict";
    throw err;
  }

  const res = await updateTenantUserRowById(tenant, userId, {
    loginEmail: normalized,
    emailVerifiedAt: new Date(),
    pendingLoginEmail: null,
  });
  if (res.status !== "updated") return null;

  return getPublicUserById(userId);
}

export async function setPendingLoginEmail(
  userId: string,
  pendingLoginEmail: string | undefined,
): Promise<void> {
  const tenant = requireTenantSubdomain();
  await updateTenantUserRowById(tenant, userId, {
    pendingLoginEmail: pendingLoginEmail ? pendingLoginEmail.trim().toLowerCase() : null,
  });
}

export async function updateOwnLinkedContact(
  userId: string,
  contact: Contact,
): Promise<Contact | null> {
  const contactId = await getLinkedContactId(userId);
  if (contactId == null) {
    const err = new Error("No linked contact for this account") as Error & {
      statusCode?: number;
      type?: string;
    };
    err.statusCode = 400;
    err.type = "no_contact_link";
    throw err;
  }
  // Own-profile updates never rewrite peer relationship graphs.
  return updateContactById(
    String(contactId),
    { ...contact, id: contactId },
    { applyRelationshipInference: false },
  );
}
