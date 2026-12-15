import { z } from "zod";
import { facultyDepartmentTransferSchema } from "../dataTransfer/schemas/facultyDepartmentTransferSchema.js";
import { facultyDesignationTransferSchema } from "../dataTransfer/schemas/facultyDesignationTransferSchema.js";
import {
  facultyTransferSchema,
  type FacultyTransferEntity,
} from "../dataTransfer/schemas/facultyTransferSchema.js";
import { importDuplicatePolicySchema } from "../dataTransfer/core/importDuplicatePolicy.js";
import { deepSanitizeStrings } from "./sanitize.js";
import { sourceRowNumbersSchema, sourceRowOffsetSchema } from "./csvImport.dto.js";

export const FACULTY_IMPORT_MAX_BATCH = 500;

const importIdempotencyKeySchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/)
  .optional();

/** Legacy `joinDate` rows pass through the manifest schema and are validated there. */
export type FacultyImportRow = Partial<FacultyTransferEntity> & { joinDate?: string };

const facultyImportRowSchema = facultyTransferSchema.importRowSchema;

export const facultyImportBodySchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    return deepSanitizeStrings(raw);
  },
  z
    .object({
      rows: z.array(facultyImportRowSchema).min(1).max(FACULTY_IMPORT_MAX_BATCH),
      label: z.string().min(1).max(200).optional(),
      idempotencyKey: importIdempotencyKeySchema,
      sourceRowOffset: sourceRowOffsetSchema,
      rowNumbers: sourceRowNumbersSchema(FACULTY_IMPORT_MAX_BATCH),
      duplicatePolicy: importDuplicatePolicySchema.optional(),
    })
    .strict(),
);

export type FacultyImportBody = z.infer<typeof facultyImportBodySchema>;

export interface FacultyImportJobPayload {
  rows: FacultyImportRow[];
  label?: string;
  viewerRole: string;
  language?: string;
  sourceRowOffset?: number;
}

const departmentImportRowSchema = facultyDepartmentTransferSchema.importRowSchema;

export const facultyDepartmentImportBodySchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    return deepSanitizeStrings(raw);
  },
  z
    .object({
      rows: z.array(departmentImportRowSchema).min(1).max(FACULTY_IMPORT_MAX_BATCH),
      label: z.string().min(1).max(200).optional(),
      idempotencyKey: importIdempotencyKeySchema,
      sourceRowOffset: sourceRowOffsetSchema,
      rowNumbers: sourceRowNumbersSchema(FACULTY_IMPORT_MAX_BATCH),
      duplicatePolicy: importDuplicatePolicySchema.optional(),
    })
    .strict(),
);

export type FacultyDepartmentImportBody = z.infer<typeof facultyDepartmentImportBodySchema>;

const designationImportRowSchema = facultyDesignationTransferSchema.importRowSchema;

export const facultyDesignationImportBodySchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    return deepSanitizeStrings(raw);
  },
  z
    .object({
      rows: z.array(designationImportRowSchema).min(1).max(FACULTY_IMPORT_MAX_BATCH),
      label: z.string().min(1).max(200).optional(),
      idempotencyKey: importIdempotencyKeySchema,
      sourceRowOffset: sourceRowOffsetSchema,
      rowNumbers: sourceRowNumbersSchema(FACULTY_IMPORT_MAX_BATCH),
      duplicatePolicy: importDuplicatePolicySchema.optional(),
    })
    .strict(),
);

export type FacultyDesignationImportBody = z.infer<typeof facultyDesignationImportBodySchema>;
