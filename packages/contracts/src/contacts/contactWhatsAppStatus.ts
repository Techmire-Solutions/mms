import { WHATSAPP_STATUS_VALUES, type WhatsAppStatus } from "./contactEntityTypes.js";

/** Labels older exports and other apps write for the stored statuses. */
const WHATSAPP_STATUS_ALIASES: Readonly<Record<string, WhatsAppStatus>> = {
  UNCHECKED: "PENDING",
  NOT_CHECKED: "PENDING",
  NOT_ON_WHATSAPP: "NOT_REGISTERED",
  UNREGISTERED: "NOT_REGISTERED",
  ERROR: "FAILED",
};

/**
 * Reads a WhatsApp status cell from an import. Case, spaces and dashes are ignored
 * ("Not Registered" → `NOT_REGISTERED`); a blank, "unknown" or unrecognised value becomes
 * `undefined`, so the contact still imports and the status is simply re-checked later.
 */
export function normalizeWhatsAppStatus(raw: unknown): WhatsAppStatus | undefined {
  if (typeof raw !== "string") return undefined;
  const key = raw
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (!key) return undefined;
  return WHATSAPP_STATUS_ALIASES[key] ?? WHATSAPP_STATUS_VALUES.find((value) => value === key);
}
