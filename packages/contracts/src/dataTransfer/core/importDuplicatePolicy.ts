import { z } from "zod";

/** How rows that repeat an existing import key are handled within one import request. */
export const IMPORT_DUPLICATE_POLICIES = ["allow", "skip", "reject"] as const;
export type ImportDuplicatePolicy = (typeof IMPORT_DUPLICATE_POLICIES)[number];
export const importDuplicatePolicySchema = z.enum(IMPORT_DUPLICATE_POLICIES);
/** Preserves the historical behaviour when a module or request does not choose a policy. */
export const DEFAULT_IMPORT_DUPLICATE_POLICY: ImportDuplicatePolicy = "allow";

/**
 * How a row that matches a record already saved in the workspace is handled:
 * `skip` leaves the saved record untouched and reports the row as a duplicate;
 * `update` writes the row's values onto the saved record.
 */
export const IMPORT_EXISTING_POLICIES = ["skip", "update"] as const;
export type ImportExistingPolicy = (typeof IMPORT_EXISTING_POLICIES)[number];
export const importExistingPolicySchema = z.enum(IMPORT_EXISTING_POLICIES);

/** Marks a row-level import issue that is a duplicate (skipped on purpose), not a failure. */
export const IMPORT_ISSUE_KIND_DUPLICATE = "duplicate" as const;
export type ImportIssueKind = typeof IMPORT_ISSUE_KIND_DUPLICATE;

/**
 * A row that matches a record already saved in the workspace, as reported by an import
 * preflight. `existingLabel` names the saved record so the user can review it.
 */
export interface ImportExistingMatch {
  row: number;
  existingId: string;
  existingLabel: string;
  /** Which identity matched, e.g. `GR Number`, `Phone Number`. */
  matchedOn: string;
  /**
   * Labels of the fields "update the saved record" would change (e.g. `Gender`, `Phone Number`);
   * empty when the row matches the saved record exactly, absent when the module does not compare.
   */
  changes?: string[];
}
