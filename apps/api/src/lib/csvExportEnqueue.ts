import type { BackgroundJobRecord, ExportFormat } from "@mms/contracts";
import { buildBackgroundJobId, buildDeterministicJobKey } from "@mms/be-core/jobs/backgroundJobIds";
import { buildPayloadDigest } from "@mms/be-core/jobs";
import {
  enqueueBackgroundJob,
  getUserBackgroundJob,
  getUserBackgroundJobDigest,
  retryFailedBackgroundJob,
  retryTerminalBackgroundJob,
} from "../services/backgroundJobWorkerService.js";
import { getExportArtifact } from "../services/exportArtifactService.js";
import { ConflictError } from "./httpErrors.js";

/** Strip includeDeleted from export query when the viewer cannot access trash. */
export function normalizeExportQuery(
  query: Record<string, unknown> | undefined,
  allowDeleted: boolean,
): Record<string, unknown> {
  const next = { ...(query ?? {}) };
  if (!allowDeleted) {
    delete next.includeDeleted;
  }
  return next;
}

export type EnqueueCsvExportJobInput = {
  tenant: string;
  userId: string;
  moduleId: string;
  /** Background job kind suffix; defaults to `export`. */
  kind?: string;
  label: string;
  query: Record<string, unknown>;
  columns?: Array<{ id: string; label?: string }>;
  filename?: string;
  format?: ExportFormat;
  language?: string;
  viewerRole: string;
  allowDeleted: boolean;
  idempotencyKey?: string;
  /** W3C traceparent to propagate into execution-time audit rows. */
  correlationId?: string;
};

/** Operation-defining export fields, excluding labels, language presentation and trace context. */
function idempotencyPayload(input: EnqueueCsvExportJobInput): Record<string, unknown> {
  return {
    query: input.query,
    columns: input.columns,
    filename: input.filename,
    format: input.format ?? "csv",
    allowDeleted: input.allowDeleted,
    viewerRole: input.viewerRole,
  };
}

function conflictMessage(existing: BackgroundJobRecord): string {
  if (existing.status === "completed") {
    return "This idempotency key belongs to a finished export with a different payload — start a new export with a new key";
  }
  return "This idempotency key was already used for a different export — start a new export";
}

/**
 * Idempotent CSV export job enqueue.
 *
 * Explicit keys are bound to a SHA-256 digest of the operation fields, so a finished job can
 * still reject a mismatched retry after its PII payload has been cleared. Without a key the
 * content hash only deduplicates jobs that are still pending/running; a finished or failed
 * export is never silently reused.
 */
export async function enqueueCsvExportJob(
  input: EnqueueCsvExportJobInput,
): Promise<BackgroundJobRecord> {
  const kind = input.kind ?? "export";
  const operationPayload = idempotencyPayload(input);
  const digest = buildPayloadDigest(operationPayload);
  const clientKey = input.idempotencyKey?.trim();
  const exportPayload = {
    ...operationPayload,
    label: input.label,
    language: input.language,
    correlationId: input.correlationId,
  };

  let jobId: string;
  let existing: BackgroundJobRecord | null = null;

  if (clientKey) {
    jobId = buildBackgroundJobId(input.tenant, input.userId, clientKey);
    existing = await getUserBackgroundJob(input.userId, jobId, input.tenant);
  } else {
    const deterministicKey = buildDeterministicJobKey({
      moduleId: input.moduleId,
      kind,
      payload: operationPayload,
    });
    const deterministicJobId = buildBackgroundJobId(input.tenant, input.userId, deterministicKey);
    const deterministicExisting = await getUserBackgroundJob(
      input.userId,
      deterministicJobId,
      input.tenant,
    );

    if (
      deterministicExisting &&
      (deterministicExisting.status === "pending" || deterministicExisting.status === "running")
    ) {
      // Double-click/HTTP retry while the original export is still in flight.
      return deterministicExisting;
    }

    // A terminal job must not be silently reused: its payload is gone and its artifact may have
    // expired. Start a genuinely new job instead.
    jobId = deterministicExisting
      ? buildBackgroundJobId(input.tenant, input.userId)
      : deterministicJobId;
  }

  if (existing) {
    const storedDigest = await getUserBackgroundJobDigest(input.userId, jobId, input.tenant);
    if (!storedDigest || storedDigest !== digest) {
      throw new ConflictError(conflictMessage(existing));
    }

    if (existing.status === "failed") {
      return retryFailedBackgroundJob(input.tenant, input.userId, existing, exportPayload);
    }
    if (existing.status === "completed") {
      // The artifact is the result of an export. A completed job whose artifact expired (or
      // whose flag was cleared after a failed download) must not be handed back as a
      // successful result: rerun the same job row so the caller's idempotency key still holds.
      if (existing.hasDownload && (await getExportArtifact(input.userId, existing.id))) {
        return existing;
      }
      return retryTerminalBackgroundJob(input.tenant, input.userId, existing, exportPayload);
    }
    if (existing.status === "cancelled") {
      return retryTerminalBackgroundJob(input.tenant, input.userId, existing, exportPayload);
    }
    // Pending/running with the same operation payload: return the existing job.
    return existing;
  }

  const runningJob: BackgroundJobRecord = {
    id: jobId,
    moduleId: input.moduleId,
    kind,
    status: "running",
    label: input.label,
    createdAt: new Date().toISOString(),
  };

  return enqueueBackgroundJob(input.tenant, input.userId, runningJob, exportPayload, digest);
}
