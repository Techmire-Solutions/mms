import {
  CONTACTS_MODULE_MANIFEST,
  type Contact,
  type ContactsImportJobPayload,
} from "@mms/contracts";
import { upsertContact } from "./contactWriteUseCases.js";
import { applyImportClearedFields, takeImportClearedFields } from "./contactImportClearedFields.js";
import { reconcileContactSystemTags } from "../systemTags/contactSystemTagUseCases.js";
import { loadContactWriteContext } from "./contactWriteContext.js";
import { invalidateDuplicateScanCache } from "./contactDuplicateScanUseCases.js";
import { describeContactUniqueViolation, readPgErrorFields } from "./contactDbErrors.js";
import {
  describeSkippedContactDuplicate,
  findExistingContactsForImport,
} from "./contactImportExisting.js";
import { tenantUserHasPermission } from "../deps.js";
import { broadcastTenantCollection } from "@mms/be-core/realtime";
import { invalidateMultiTierCache } from "@mms/be-core/cache";
import { logger } from "@mms/be-core/logger";
import type { ContactsRepository } from "../repository/contactsRepository.js";
import { contactsRepository } from "../repository/contactsRepositoryAdapter.js";
import { loadPreviousRelationshipTargets } from "./contactRelationshipIds.js";
import { mapActionStringToAuditType, recordModernAuditEvent } from "@mms/be-core/audit";

/** Per-item failure detail captured for the job label / logs (bounded). */
const MAX_RECORDED_FAILURES = 5;
/** Row-level errors persisted on the job (matches the job DTO cap). */
const MAX_ROW_ERRORS = 500;

export interface ContactsImportJobRunContext {
  tenant: string;
  userId: string;
  jobId: string;
  updateProgress: (current: number, total: number) => Promise<void>;
}

export interface ContactsImportJobResult {
  /** Rows written: `added` (new contacts) + `updated` (rows matched to an existing contact). */
  imported: number;
  added: number;
  updated: number;
  failed: number;
  total: number;
  failures: string[];
  /** 1-based batch row + human reason for every failed or skipped contact (bounded). */
  errors: Array<{ row: number; reason: string; kind?: "duplicate" }>;
  /** Rows skipped because they match a saved contact (`existingPolicy: "skip"`). */
  skipped: number;
}

function toFriendlyImportReason(error: unknown, contact?: Contact): string {
  const unique = describeContactUniqueViolation(error, contact);
  if (unique) return unique.message;
  const code = readPgErrorFields(error)?.code ?? "";
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (code === "23505" || lower.includes("duplicate key") || lower.includes("unique constraint")) {
    return "A contact with this phone number, email, or ID already exists.";
  }
  if (code === "23503" || lower.includes("foreign key constraint")) {
    return "A referenced record for this contact could not be found.";
  }
  if (code === "22P02" || lower.includes("invalid input syntax")) {
    return "One or more fields have an invalid format.";
  }
  if (
    lower.startsWith("failed query:") ||
    lower.includes("insert into ") ||
    lower.includes("update ")
  ) {
    return "Could not save contact due to a database constraint.";
  }
  return raw;
}

function describeImportFailure(contact: Contact | undefined, error: unknown): string {
  const message = toFriendlyImportReason(error, contact);
  const name =
    contact?.name?.trim() || [contact?.firstName, contact?.lastName].filter(Boolean).join(" ");
  return (name ? `${name}: ${message}` : message).slice(0, 500);
}

/**
 * Runs a queued contacts import batch.
 *
 * Replaces the former N-sequential-POST loop: one job upserts the batch in the worker, reports
 * progress per contact, and writes **one** aggregate `contact.import` audit row rather than
 * relying on the client to recount. Per-item failures never abort the batch.
 */
export async function runContactsImportJob(
  payload: ContactsImportJobPayload,
  context: ContactsImportJobRunContext,
  repo: ContactsRepository = contactsRepository,
): Promise<ContactsImportJobResult> {
  const contacts = Array.isArray(payload.contacts) ? payload.contacts : [];
  const preErrors = Array.isArray(payload.preErrors) ? payload.preErrors : [];
  // Records the route rejected still count toward the file total so the job reports them.
  const total = Math.max(payload.originalTotal ?? contacts.length, contacts.length);
  const sourceRowOffset = payload.sourceRowOffset ?? 0;
  const rowNumbers =
    Array.isArray(payload.rowNumbers) && payload.rowNumbers.length === contacts.length
      ? payload.rowNumbers
      : undefined;
  const sourceRowAt = (index: number): number => rowNumbers?.[index] ?? sourceRowOffset + index + 1;
  // Current role + tenant catalog, not the queue-time role (revoked roles must not import).
  const canRestore = await tenantUserHasPermission(
    context.tenant,
    context.userId,
    CONTACTS_MODULE_MANIFEST.permissions.delete,
  );
  const canWrite = await tenantUserHasPermission(
    context.tenant,
    context.userId,
    CONTACTS_MODULE_MANIFEST.permissions.write,
  );
  if (!canWrite) {
    // The user lost `contacts.write` between enqueue and execution: fail the
    // whole batch rather than writing with a stale grant (mms-auth-security §3).
    const failures = [`Permission revoked: ${CONTACTS_MODULE_MANIFEST.permissions.write}`];
    await recordContactsImportAudit(context, 0, total, total);
    const errors = [
      ...preErrors,
      ...contacts.map((_, index) => ({ row: sourceRowAt(index), reason: failures[0] ?? "" })),
    ]
      .sort((a, b) => a.row - b.row)
      .slice(0, MAX_ROW_ERRORS);
    return {
      imported: 0,
      added: 0,
      updated: 0,
      failed: total,
      total,
      failures,
      errors,
      skipped: 0,
    };
  }
  const language = payload.language || "en";
  const failures: string[] = [];
  const errors: Array<{ row: number; reason: string; kind?: "duplicate" }> = [...preErrors];
  // Historical behaviour updates the matched contact; `skip` leaves it untouched.
  const skipExisting = payload.existingPolicy === "skip";
  let skipped = 0;
  const importedContactIds = new Set<string>();
  let imported = 0;
  let added = 0;

  await context.updateProgress(0, total);
  // Tenant configuration is identical for every record: read it once (~5 queries each).
  const writeContext = await loadContactWriteContext();
  // Present only when the user chose to erase saved values for blank cells.
  const blankColumns = contacts.map((record) => takeImportClearedFields(record));
  // A re-imported export row has no id: point it at the contact it already describes.
  const { rows, existing } = await findExistingContactsForImport(
    context.tenant,
    contacts as Contact[],
    writeContext.runtimeDefaults.defaultPhoneCountryCode,
    repo,
  );
  // The batch replaces each contact's relationship list; retain the prior targets
  // so a removed guardian link archives the former related contact's role tag.
  const payloadIds = Array.from(
    new Set(
      rows
        .map((contact) => contact.id)
        .filter((id): id is string | number => id != null)
        .map(String),
    ),
  );
  const previousTargets = await loadPreviousRelationshipTargets(repo, context.tenant, payloadIds);

  for (let index = 0; index < contacts.length; index += 1) {
    const match = existing[index];
    if (skipExisting && match) {
      skipped += 1;
      if (errors.length < MAX_ROW_ERRORS) {
        errors.push({
          row: sourceRowAt(index),
          reason: describeSkippedContactDuplicate(match),
          kind: "duplicate",
        });
      }
      continue;
    }
    try {
      const row = rows[index] as Contact;
      const incoming = match ? applyImportClearedFields(row, blankColumns[index] ?? []).row : row;
      const saved = await upsertContact(incoming, {
        canRestore,
        language,
        actorId: context.userId,
        // The queued import writes with the enqueuing user's role, so a hidden
        // tab is never written by an import either (R4-03).
        viewerRole: payload.viewerRole,
        context: writeContext,
        batchMode: true,
        // Re-importing an export must not drop a contact over a number saved before the
        // per-country length rule (the merge path writes these the same way).
        allowLegacyPhones: true,
      });
      if (saved?.contact?.id != null) importedContactIds.add(String(saved.contact.id));
      imported += 1;
      if (saved?.created) added += 1;
    } catch (error) {
      if (failures.length < MAX_RECORDED_FAILURES) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
      if (errors.length < MAX_ROW_ERRORS) {
        errors.push({
          row: sourceRowAt(index),
          reason: describeImportFailure(rows[index] as Contact | undefined, error),
        });
      }
    }
    // Report progress often enough to feel live without hammering the job row.
    if ((index + 1) % 10 === 0 || index + 1 === contacts.length) {
      await context.updateProgress(preErrors.length + index + 1, total);
    }
  }

  // Per-record side effects were suppressed by `batchMode`; run each once for the batch.
  if (imported > 0) {
    // Batch writes skip per-record role probes; reconcile the imported contacts and
    // any relationship target they just unlinked.
    const reconcileIds = [...importedContactIds, ...previousTargets];
    if (reconcileIds.length > 0) {
      await reconcileContactSystemTags(context.tenant, reconcileIds, {
        actorId: context.userId,
      });
    }
    await invalidateDuplicateScanCache();
    // Batch mode skipped the per-record domain invalidation: drop the cached
    // list/metric reads once so the post-import refetch sees the new rows.
    await invalidateMultiTierCache({ tenantId: context.tenant, domain: "contacts" });
    // The import runs in the worker: use the explicit tenant, not the request context. Awaited so
    // the cached metric cards are gone before the job completes and the client refetches them.
    await broadcastTenantCollection(context.tenant, "contacts");
  }

  // Skipped duplicates were left alone on purpose: they are not failures.
  const failed = total - imported - skipped;
  await recordContactsImportAudit(context, imported, failed, total);

  errors.sort((a, b) => a.row - b.row);
  return {
    imported,
    added,
    updated: imported - added,
    failed,
    total,
    failures,
    errors: errors.slice(0, MAX_ROW_ERRORS),
    skipped,
  };
}

async function recordContactsImportAudit(
  context: ContactsImportJobRunContext,
  imported: number,
  failed: number,
  total: number,
): Promise<void> {
  try {
    await recordModernAuditEvent({
      workspaceSubdomain: context.tenant,
      tableName: CONTACTS_MODULE_MANIFEST.moduleId,
      recordId: context.jobId,
      actionType: mapActionStringToAuditType("contact.import"),
      realUserId: context.userId,
      newState: {
        summary:
          failed > 0
            ? `Imported ${imported}/${total} contact(s) (${failed} failed)`
            : `Imported ${imported} contact(s)`,
        action: "contact.import",
      },
    });
  } catch (error) {
    logger.error(
      { err: error instanceof Error ? error.message : String(error) },
      "contacts import audit event append failed",
    );
  }
}

/** Human job label for a finished batch (the jobs tray shows this). */
export function buildContactsImportJobLabel(result: ContactsImportJobResult): string {
  const parts = [
    result.added > 0 ? `${result.added} added` : "",
    result.updated > 0 ? `${result.updated} updated` : "",
    result.skipped > 0 ? `${result.skipped} duplicates skipped` : "",
    result.failed > 0 ? `${result.failed} failed` : "",
  ].filter(Boolean);
  const detail = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  if (result.failed > 0 || result.skipped > 0) {
    return `Imported ${result.imported} of ${result.total} contacts${detail}`;
  }
  return `Imported ${result.imported} contacts${detail}`;
}
