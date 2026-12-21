import type { Contact } from "@mms/contracts";
import { typedPhoneForDigits } from "./contactPhoneDisplay.js";

/** Field attribution for a Postgres unique violation on a contact write. */
export interface ParsedUniqueConstraintError {
  fieldId: string;
  tabId: string;
  message: string;
}

interface PgErrorFields {
  code: string;
  constraint: string;
  detail: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * Reads the Postgres error fields from an error or its `cause` chain.
 * Drizzle wraps driver errors in `DrizzleQueryError("Failed query: …")` and keeps
 * the `pg` error (with `code`, `constraint`, `detail`) on `cause`.
 */
export function readPgErrorFields(error: unknown): PgErrorFields | null {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth += 1) {
    const record = asRecord(current);
    if (!record) return null;
    if (typeof record.code === "string" && /^[0-9A-Z]{5}$/.test(record.code)) {
      return {
        code: record.code,
        constraint: typeof record.constraint === "string" ? record.constraint : "",
        detail: typeof record.detail === "string" ? record.detail : "",
      };
    }
    current = record.cause;
  }
  return null;
}

/** Last value of `Key (cols)=(v1, v2) already exists.` — the user-facing value. */
function conflictingValue(detail: string): string {
  const match = /\)=\((.*)\) already exists/.exec(detail);
  if (!match) return "";
  const parts = match[1].split(",");
  return (parts[parts.length - 1] ?? "").trim();
}

/**
 * Maps a unique violation (raw or Drizzle-wrapped) to the field it concerns. `input` is the
 * submitted contact, so a phone conflict names the number as the user typed it.
 */
export function describeContactUniqueViolation(
  error: unknown,
  input?: Partial<Contact>,
): ParsedUniqueConstraintError | null {
  const pg = readPgErrorFields(error);
  if (!pg || pg.code !== "23505") return null;
  const value = conflictingValue(pg.detail);
  const taken = (label: string, fallback: string) =>
    value ? `${label} ${value} already belongs to another contact` : fallback;
  const has = (needle: string) => pg.constraint.includes(needle) || pg.detail.includes(needle);

  if (has("cnic")) {
    return {
      fieldId: "cnic",
      tabId: "basic",
      message: taken("CNIC", "CNIC must be unique per contact"),
    };
  }
  if (has("phone")) {
    return {
      fieldId: "number",
      tabId: "phones",
      message: value
        ? `Phone number ${typedPhoneForDigits(value, input)} already belongs to another contact`
        : "Phone number must be unique per contact",
    };
  }
  if (has("email")) {
    return {
      fieldId: "address",
      tabId: "emails",
      message: taken("Email", "Email address must be unique per contact"),
    };
  }
  // Unknown future unique constraints must not masquerade as CNIC.
  return { fieldId: "value", tabId: "basic", message: "Value must be unique per contact" };
}
