import { normalizeRoleExpiry } from "@mms/contracts";
import { HttpDomainError } from "@mms/be-core/http/errors";

/** Profile markers written when a role is granted for a limited time. */
export interface TemporaryRoleMarkers {
  temporaryRole: true;
  roleExpiry: string;
}

function startOfDay(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/**
 * Validates and normalizes the temporary-role fields of a create/invite payload.
 *
 * Returns `null` when the account gets a permanent role. A temporary role must
 * carry a parseable expiry that has not already passed — silently accepting
 * either would let an administrator believe access ends when it does not.
 */
export function resolveTemporaryRoleAssignment(
  input: { temporaryRole?: unknown; roleExpiry?: unknown },
  now: Date = new Date(),
): TemporaryRoleMarkers | null {
  const wantsTemporaryRole = input.temporaryRole === true;
  const rawExpiry = typeof input.roleExpiry === "string" ? input.roleExpiry.trim() : "";

  if (!wantsTemporaryRole) {
    if (rawExpiry) {
      throw new HttpDomainError(
        400,
        "role_expiry_without_temporary_role",
        "An expiry date requires a temporary role",
      );
    }
    return null;
  }

  const roleExpiry = normalizeRoleExpiry(rawExpiry);
  if (!roleExpiry) {
    throw new HttpDomainError(
      400,
      "role_expiry_required",
      "Choose the date the temporary role expires",
    );
  }
  if (new Date(roleExpiry).getTime() < startOfDay(now)) {
    throw new HttpDomainError(
      400,
      "role_expiry_past",
      "The temporary role expiry must be today or later",
    );
  }

  return { temporaryRole: true, roleExpiry };
}

/** Profile keys cleared once a temporary role has been applied or withdrawn. */
export const TEMPORARY_ROLE_PROFILE_KEYS = [
  "temporaryRole",
  "roleExpiry",
  "rolePriorRole",
] as const;

/**
 * Profile patch for a create/update that changes a role, according to whether it
 * is a temporary grant.
 *
 * - Permanent change: every temporary-role marker is cleared, so a pending expiry
 *   can never withdraw the role the administrator just chose.
 * - Temporary grant: the expiry is persisted together with the *current* role as
 *   the fallback, which is what lets the sweep demote instead of suspend.
 */
export function resolveTemporaryGrantPatch(input: {
  temporaryRole?: unknown;
  roleExpiry?: unknown;
  nextRole: string | undefined;
  currentRole: string | undefined;
  roleLocked: boolean;
}): Record<string, unknown> {
  const temporaryGrant = resolveTemporaryRoleAssignment({
    temporaryRole: input.temporaryRole,
    roleExpiry: input.roleExpiry,
  });
  if (temporaryGrant) {
    if (input.roleLocked) {
      throw new HttpDomainError(
        400,
        "temporary_role_locked",
        "This role is managed by faculty designations and cannot be time-limited",
      );
    }
    if (input.nextRole === undefined || input.nextRole === input.currentRole) {
      throw new HttpDomainError(
        400,
        "temporary_role_requires_change",
        "Choose the higher role this account may hold temporarily",
      );
    }
    return {
      temporaryRole: true,
      roleExpiry: temporaryGrant.roleExpiry,
      rolePriorRole: input.currentRole ?? null,
    };
  }
  const roleChanged =
    input.nextRole !== undefined && !input.roleLocked && input.nextRole !== input.currentRole;
  return roleChanged
    ? Object.fromEntries(TEMPORARY_ROLE_PROFILE_KEYS.map((key) => [key, null]))
    : {};
}
