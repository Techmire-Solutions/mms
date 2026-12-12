/**
 * Universal system/lifecycle/identity keys stripped when cloning a record into
 * a new-record draft. Covers both camelCase and snake_case module schemas.
 */
export const COPY_OMIT_SYSTEM_KEYS = [
  "id",
  "version",
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
  "deletedAt",
  "deletedBy",
  "deletionReason",
  "restoredAt",
  "restoredBy",
  "deletedWithCascade",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
  "deleted_at",
  "deleted_by",
  "deletion_reason",
  "restored_at",
  "restored_by",
] as const;

export interface CreateCopyDraftOptions<T extends object> {
  /** Module-specific identity, unique, or computed keys to omit (e.g. `grNumber`, `ref`, `receipt_no`). */
  omitKeys?: readonly (keyof T | string)[];
  /** Explicit field overrides applied on top of the cloned values (e.g. `{ status: "draft" }`). */
  overrides?: Partial<T>;
}

/**
 * Clones a source record into a create-mode draft, stripping system/audit/CAS
 * keys plus any module-specific identity keys, then applying `overrides`.
 */
export function createCopyDraft<T extends object>(
  source: T,
  options: CreateCopyDraftOptions<T> = {},
): Partial<T> {
  const omit = new Set<string>([
    ...COPY_OMIT_SYSTEM_KEYS,
    ...(options.omitKeys ?? []).map((k) => String(k)),
  ]);

  const draft: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (omit.has(key) || value === undefined) continue;
    draft[key] = value;
  }

  if (options.overrides) {
    for (const [key, value] of Object.entries(options.overrides)) {
      draft[key] = value;
    }
  }

  return draft as Partial<T>;
}
