import { z } from "zod";
import { contactRecordSchema } from "../contacts/contactsModuleManifest.js";
import { WHATSAPP_STATUS_VALUES } from "../contacts/contactEntityTypes.js";
import { mergePhoneNumberSchema } from "../contacts/contactNestedSchemas.js";
import { normalizeWhatsAppStatus } from "../contacts/contactWhatsAppStatus.js";
import { deepSanitizeStrings } from "./sanitize.js";
import { contactImportFormatIssues } from "./contactsImportFormatChecks.js";
import { sourceRowNumbersSchema, sourceRowOffsetSchema } from "./csvImport.dto.js";
import {
  importExistingPolicySchema,
  type ImportExistingPolicy,
} from "../dataTransfer/core/importDuplicatePolicy.js";

/**
 * Parsed contacts may still carry the pre-verification `unknown` WhatsApp state.
 *
 * Phones keep their shape check but not the per-country length rule: an import must take back
 * every row the Contacts export wrote, including numbers saved before that rule existed (for
 * example a 9-digit number under +91). The worker writes them the same way a merge does.
 */
const importContactRecordShape = contactRecordSchema.extend({
  whatsappStatus: z.enum(WHATSAPP_STATUS_VALUES).optional(),
  phones: z.array(mergePhoneNumberSchema).optional(),
});

/**
 * A WhatsApp status is a re-checkable hint, never a reason to drop a contact: values written by
 * older exports or other apps ("Registered", "unchecked", "unknown") are normalised or dropped.
 */
function normalizeImportStatuses(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const record: Record<string, unknown> = { ...raw };
  if ("whatsappStatus" in record) {
    const status = normalizeWhatsAppStatus(record.whatsappStatus);
    if (status) record.whatsappStatus = status;
    else delete record.whatsappStatus;
  }
  if (Array.isArray(record.phones)) {
    record.phones = record.phones.map((phone: unknown) => {
      if (!phone || typeof phone !== "object" || Array.isArray(phone)) return phone;
      const item: Record<string, unknown> = { ...phone };
      if (!("whatsappStatus" in item)) return item;
      const status = normalizeWhatsAppStatus(item.whatsappStatus);
      if (status) item.whatsappStatus = status;
      else delete item.whatsappStatus;
      return item;
    });
  }
  return record;
}

const importContactRecordSchema = z.preprocess(normalizeImportStatuses, importContactRecordShape);

/**
 * Max contacts accepted by one `POST /api/contacts/import` job.
 *
 * Keeps the request body inside the server body limit (default 1 MB) and the per-job
 * progress reporting meaningful; clients chunk larger vCard files into several jobs.
 */
export const CONTACTS_IMPORT_MAX_BATCH = 500;

/**
 * Client-side ingestion caps for a selected vCard/CSV file.
 *
 * The batch cap protects the API; these protect the browser from parsing a file
 * that cannot be imported at all (full-text read + synchronous parse on the main
 * thread) or from holding an unbounded preview list in memory.
 */
export const CONTACTS_IMPORT_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const CONTACTS_IMPORT_MAX_CONTACTS = 5_000;

const importIdempotencyKeySchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/)
  .optional();

/**
 * Queued contacts import body.
 *
 * `contacts` items are only shape-checked as objects here: each record is validated on its own
 * by `partitionContactsImportRecords`, so one malformed card (an invalid email, a bad social URL)
 * becomes a per-row failure instead of rejecting the whole batch with a generic save error.
 * `rowNumbers` carries the exact source-file row of each record so failures name the sheet row.
 */
export const contactsImportBodySchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    return deepSanitizeStrings(raw);
  },
  z
    .object({
      contacts: z.array(z.record(z.string(), z.unknown())).min(1).max(CONTACTS_IMPORT_MAX_BATCH),
      label: z.string().min(1).max(200).optional(),
      idempotencyKey: importIdempotencyKeySchema,
      sourceRowOffset: sourceRowOffsetSchema,
      rowNumbers: sourceRowNumbersSchema(CONTACTS_IMPORT_MAX_BATCH),
      /** Rows matching a saved contact: `update` it (default) or `skip` the row. */
      existingPolicy: importExistingPolicySchema.optional(),
    })
    .strict(),
);

/** Read-only contacts import preflight: per-record validation plus matches to saved contacts. */
export const contactsImportPreflightBodySchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    return deepSanitizeStrings(raw);
  },
  z
    .object({
      contacts: z.array(z.record(z.string(), z.unknown())).min(1).max(CONTACTS_IMPORT_MAX_BATCH),
      sourceRowOffset: sourceRowOffsetSchema,
      rowNumbers: sourceRowNumbersSchema(CONTACTS_IMPORT_MAX_BATCH),
    })
    .strict(),
);

export type ContactsImportBody = z.infer<typeof contactsImportBodySchema>;

export type ImportContactRecord = z.infer<typeof importContactRecordSchema>;

export interface ContactsImportPartition {
  valid: ImportContactRecord[];
  /** Source row of each `valid` record (parallel array). */
  rowNumbers: number[];
  errors: Array<{ row: number; reason: string }>;
}

function importRecordLabel(record: Record<string, unknown>): string {
  const name = typeof record.name === "string" ? record.name.trim() : "";
  if (name) return name;
  return [record.firstName, record.lastName]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ")
    .trim();
}

/**
 * Validates each queued import record independently. Valid records keep their source row; an
 * invalid record becomes a `{ row, reason }` failure naming the contact and the offending field.
 */
export function partitionContactsImportRecords(
  records: readonly Record<string, unknown>[],
  options: { rowNumbers?: readonly number[]; sourceRowOffset?: number } = {},
): ContactsImportPartition {
  const offset = options.sourceRowOffset ?? 0;
  const rowNumbers =
    options.rowNumbers && options.rowNumbers.length === records.length
      ? options.rowNumbers
      : undefined;
  const result: ContactsImportPartition = { valid: [], rowNumbers: [], errors: [] };
  records.forEach((record, index) => {
    const row = rowNumbers?.[index] ?? offset + index + 1;
    const parsed = importContactRecordSchema.safeParse(record);
    const formatIssues = parsed.success ? contactImportFormatIssues(record) : [];
    if (formatIssues.length > 0) {
      const label = importRecordLabel(record);
      const detail = formatIssues.join("; ");
      result.errors.push({ row, reason: (label ? `${label}: ${detail}` : detail).slice(0, 500) });
      return;
    }
    if (parsed.success) {
      result.valid.push(parsed.data);
      result.rowNumbers.push(row);
      return;
    }
    const detail = parsed.error.issues
      .slice(0, 3)
      .map((issue) => {
        const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
        return `${path}${issue.message}`;
      })
      .join("; ");
    const label = importRecordLabel(record);
    result.errors.push({ row, reason: (label ? `${label}: ${detail}` : detail).slice(0, 500) });
  });
  return result;
}

/** Job payload the import route hands to the `contacts:import` worker. */
export interface ContactsImportJobPayload {
  contacts: Array<Record<string, unknown>>;
  label?: string;
  /** Enqueuing user's role — the worker applies delete-permission gating for restores. */
  viewerRole: string;
  language?: string;
  sourceRowOffset?: number;
  /** Exact source row per contact (parallel to `contacts`); preferred over the offset. */
  rowNumbers?: number[];
  /** Records rejected by per-record validation before queueing; reported with the job. */
  preErrors?: Array<{ row: number; reason: string }>;
  /** Records received before validation filtering; keeps the job total aligned with the file. */
  originalTotal?: number;
  /** Rows matching a saved contact: `update` (default, historical behaviour) or `skip`. */
  existingPolicy?: ImportExistingPolicy;
}
