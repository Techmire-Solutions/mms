import { z } from "zod";

/** How rows that repeat an existing import key are handled within one import request. */
export const IMPORT_DUPLICATE_POLICIES = ["allow", "skip", "reject"] as const;
export type ImportDuplicatePolicy = (typeof IMPORT_DUPLICATE_POLICIES)[number];
export const importDuplicatePolicySchema = z.enum(IMPORT_DUPLICATE_POLICIES);
/** Preserves the historical behaviour when a module or request does not choose a policy. */
export const DEFAULT_IMPORT_DUPLICATE_POLICY: ImportDuplicatePolicy = "allow";
