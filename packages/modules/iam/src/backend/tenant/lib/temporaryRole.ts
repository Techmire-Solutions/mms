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
