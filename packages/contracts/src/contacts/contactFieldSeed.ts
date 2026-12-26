/** Default contact field seed — SSOT for contactFieldsStore and DB seed. */
import type { FieldDefinition } from "./contactFieldSchemaTypes.js";
import { INITIAL_FIELD_SEED_IDENTITY } from "./contactFieldSeedIdentity.js";
import { INITIAL_FIELD_SEED_PROFILE } from "./contactFieldSeedProfile.js";
import { INITIAL_FIELD_SEED_AFFILIATIONS } from "./contactFieldSeedAffiliations.js";

export { INITIAL_FIELD_SEED_IDENTITY, INITIAL_FIELD_SEED_PROFILE, INITIAL_FIELD_SEED_AFFILIATIONS };

// ── Default seed constants ────────────────────────────────────────────────────
// Single source of truth for all default field, tab, and column definitions.
// Consumed by contactFieldsStore (frontend) and any future DB seed.
// Hardcoding these values anywhere else is banned per mms-fields.md.

export const INITIAL_FIELD_SEED: Record<string, FieldDefinition[]> = {
  ...INITIAL_FIELD_SEED_IDENTITY,
  ...INITIAL_FIELD_SEED_PROFILE,
  ...INITIAL_FIELD_SEED_AFFILIATIONS,
};

/** Built-in fields added after workspaces could already have saved their own field settings. */
const LATER_BASIC_FIELD_KEYS: ReadonlySet<string> = new Set(["fatherName"]);

/**
 * Saved field definitions plus any built-in field they predate, or the seed when nothing was
 * saved. Without this, a workspace that once saved Setup would never see a new built-in field.
 */
export function withLaterContactFields(
  fields: Record<string, FieldDefinition[]> | null | undefined,
): Record<string, FieldDefinition[]> {
  if (!fields || Object.keys(fields).length === 0) return INITIAL_FIELD_SEED;
  const basic = fields.basic ?? [];
  const missing = (INITIAL_FIELD_SEED_IDENTITY.basic ?? []).filter(
    (seed) =>
      LATER_BASIC_FIELD_KEYS.has(seed.key) && !basic.some((field) => field.key === seed.key),
  );
  return missing.length > 0 ? { ...fields, basic: [...basic, ...missing] } : fields;
}
