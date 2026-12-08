import { HttpDomainError } from "@mms/be-core/http/errors";
import { loadUserFieldConfig } from "../services/userConfigService.js";

/**
 * Auth, lifecycle and setup keys that are managed by the server. A custom-field
 * write can never address them: the tenant field registry keys are ids, but a
 * forged payload could still try `{"role":"super_admin"}`, and the map is merged
 * into the same `profile_json` row that hydrates a workspace user.
 */
export const RESERVED_USER_INPUT_KEYS: ReadonlySet<string> = new Set([
  "id",
  "workspaceSubdomain",
  "tenantId",
  "workspaceId",
  "loginEmail",
  "email",
  "username",
  "passwordHash",
  "name",
  "phone",
  "role",
  "contactId",
  "status",
  "twoFactorEnabled",
  "emailVerifiedAt",
  "pendingLoginEmail",
  "mustChangePassword",
  "createdAt",
  "createdDate",
  "updatedAt",
  "lastLogin",
  "failedLoginAttempts",
  "activeSessions",
  "avatarInitials",
  "roleSource",
  "rolePriorRole",
  "deletedAt",
  "deletedBy",
  "deletionReason",
  "restoredAt",
  "restoredBy",
  "deletedWithCascade",
  "profileJson",
  "setupMethod",
  "password",
  "temporaryPassword",
  "forceReset",
  "sendEmail",
  "temporaryRole",
  "roleExpiry",
  "expectedUpdatedAt",
  "customFields",
]);

/** Upper bounds so a single write cannot bloat `profile_json`. */
const MAX_CUSTOM_FIELD_ENTRIES = 60;
const MAX_CUSTOM_FIELD_KEY_LENGTH = 64;
const MAX_CUSTOM_FIELD_VALUE_LENGTH = 2000;

/** Scalar a Setup custom field stores. `null` clears the value on update. */
export type UserCustomFieldValue = string | number | boolean | null;

/** Loads the tenant field registry; injected in tests to avoid a real DB read. */
export type UserCustomFieldConfigLoader = () => Promise<
  { customFields?: ReadonlyArray<{ id?: unknown } | null | undefined> } | null | undefined
>;

function invalid(message: string): HttpDomainError {
  return new HttpDomainError(400, "validation_error", message);
}

/**
 * Validates the `customFields` map of a create/invite/edit payload against the
 * tenant field registry and returns only the scalars that may be persisted into
 * `profile_json`.
 *
 * Unknown keys are rejected rather than dropped: the Users form renders every
 * configured field, so a value the server cannot place is a contract defect the
 * caller must see, not a silent data loss.
 */
export async function resolveUserCustomFieldValues(
  values: unknown,
  loadConfig: UserCustomFieldConfigLoader = loadUserFieldConfig,
): Promise<Record<string, UserCustomFieldValue>> {
  if (values === undefined || values === null) return {};
  if (typeof values !== "object" || Array.isArray(values)) {
    throw invalid("customFields must be an object keyed by custom-field id");
  }

  const entries = Object.entries(values as Record<string, unknown>);
  if (entries.length === 0) return {};
  if (entries.length > MAX_CUSTOM_FIELD_ENTRIES) {
    throw invalid(`A user can carry at most ${MAX_CUSTOM_FIELD_ENTRIES} custom-field values`);
  }

  const registry = (await loadConfig())?.customFields ?? [];
  const knownKeys = new Set<string>();
  for (const field of registry) {
    if (field && typeof field.id === "string" && field.id.trim()) {
      knownKeys.add(field.id.trim());
    }
  }

  const resolved: Record<string, UserCustomFieldValue> = {};
  for (const [rawKey, rawValue] of entries) {
    const key = rawKey.trim();
    if (!key || key.length > MAX_CUSTOM_FIELD_KEY_LENGTH) {
      throw invalid("Custom-field ids must be 1–64 characters");
    }
    if (RESERVED_USER_INPUT_KEYS.has(key)) {
      throw new HttpDomainError(
        400,
        "reserved_user_field",
        `"${key}" is a server-managed user field and cannot be set as a custom field`,
      );
    }
    if (!knownKeys.has(key)) {
      throw new HttpDomainError(400, "unknown_custom_field", `Unknown custom field "${key}"`);
    }
    if (rawValue === undefined) continue;
    if (rawValue === null) {
      resolved[key] = null;
      continue;
    }
    if (typeof rawValue === "string") {
      if (rawValue.length > MAX_CUSTOM_FIELD_VALUE_LENGTH) {
        throw invalid(`Custom field "${key}" exceeds ${MAX_CUSTOM_FIELD_VALUE_LENGTH} characters`);
      }
      resolved[key] = rawValue;
      continue;
    }
    if (typeof rawValue === "number") {
      if (!Number.isFinite(rawValue)) {
        throw invalid(`Custom field "${key}" must be a finite number`);
      }
      resolved[key] = rawValue;
      continue;
    }
    if (typeof rawValue === "boolean") {
      resolved[key] = rawValue;
      continue;
    }
    throw invalid(`Custom field "${key}" must be text, a number or a boolean`);
  }

  return resolved;
}
