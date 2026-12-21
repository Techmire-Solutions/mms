import type { BackgroundJobRecord, Contact, ImportExistingPolicy } from "@mms/contracts";
import { startServerBackgroundJob } from "@mms/fe-core/backgroundJobs";
import { mergeRejectedImportRows } from "./mergeRejectedImportRows";

/**
 * Queue one contacts import batch and poll until the worker finishes.
 *
 * Replaces the former one-POST-per-contact loop: a batch is a single request, the worker
 * upserts each contact, and the returned terminal job reports the counts via
 * `progress.current` (imported) / `progress.total` (received). Rows the route rejected before
 * queueing come back in the 202 and are merged into the job's row errors.
 *
 * The payload deliberately omits `viewerRole` — the route derives it from the session, and
 * `contactsImportBodySchema` validates the body server-side.
 */
export async function startServerContactsImport(options: {
  contacts: Contact[];
  label: string;
  idempotencyKey?: string;
  sourceRowOffset?: number;
  /** Exact source-file row per contact, parallel to `contacts`. */
  rowNumbers?: number[];
  /** Rows matching a saved contact: skip them or update the saved contact. */
  existingPolicy?: ImportExistingPolicy;
  onProgress?: (job: BackgroundJobRecord) => void;
}): Promise<BackgroundJobRecord> {
  let rejected: Array<{ row: number; reason: string }> | undefined;
  const job = await startServerBackgroundJob({
    path: "/api/contacts/import",
    body: {
      contacts: options.contacts,
      label: options.label,
      idempotencyKey: options.idempotencyKey,
      sourceRowOffset: options.sourceRowOffset,
      ...(options.rowNumbers ? { rowNumbers: options.rowNumbers } : {}),
      ...(options.existingPolicy ? { existingPolicy: options.existingPolicy } : {}),
    },
    onProgress: options.onProgress,
    onAccepted: (response) => {
      rejected = response.rejected;
    },
  });
  // Rows rejected before queueing keep their reason even if the worker drops them.
  return mergeRejectedImportRows(job, rejected);
}
