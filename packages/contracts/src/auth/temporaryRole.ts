/**
 * Temporary-role expiry helpers shared by the API gate, the expiry sweep and the UI.
 */

/** Matches a bare calendar date (`YYYY-MM-DD`) from a date picker. */
const ROLE_EXPIRY_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalizes a tenant temporary-role expiry into an ISO instant.
 *
 * A date picker sends the calendar date the administrator chose, and the role is
 * expected to last *through* that day, so a date-only value is stored at
 * `23:59:59.999Z`. Anything already carrying a time is kept as sent, and an
 * unparseable value normalizes to `null` (the caller rejects it).
 */
export function normalizeRoleExpiry(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (ROLE_EXPIRY_DATE_ONLY.test(trimmed)) {
    const endOfDay = new Date(`${trimmed}T23:59:59.999Z`);
    return Number.isNaN(endOfDay.getTime()) ? null : endOfDay.toISOString();
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * Whether a persisted temporary-role expiry has passed.
 *
 * Used by the login gate and the expiry sweep; an absent or unparseable value is
 * never treated as expired so a corrupted profile cannot lock an account out.
 */
export function isTemporaryRoleExpired(expiry: unknown, now: Date = new Date()): boolean {
  const normalized = normalizeRoleExpiry(typeof expiry === "string" ? expiry : null);
  if (!normalized) return false;
  return new Date(normalized).getTime() <= now.getTime();
}
