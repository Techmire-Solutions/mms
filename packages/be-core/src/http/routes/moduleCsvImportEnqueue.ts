import type { FastifyReply, FastifyRequest } from "fastify";
import {
  normalizeAppLanguage,
  type AppLanguageCode,
  type BackgroundJobRecord,
  type ImportDuplicatePolicy,
  type ImportExistingPolicy,
  type User,
} from "@mms/contracts";
import { getRequestAuditContext, getRequestTenant } from "../tenantContext.js";
import { sendForbidden, sendServiceUnavailable } from "../errors/index.js";
import { recordModernAuditEvent, mapActionStringToAuditType } from "../../audit/index.js";
import { getJobEnqueuer } from "../../jobs/jobEnqueuer.js";
import { buildBackgroundJobId, buildDeterministicJobKey } from "../../jobs/backgroundJobIds.js";
import { buildPayloadDigest } from "../../jobs/payloadDigest.js";

export interface ModuleCsvImportQueueOptions {
  moduleId: string;
  defaultLabel: string;
  entityNoun: string;
  queueAuditAction: string;
}

export interface ModuleCsvImportQueueInput {
  rows: unknown[];
  sourceRowOffset: number;
  rowNumbers?: number[];
  label?: string;
  idempotencyKey?: string;
  language?: AppLanguageCode;
  /** Effective duplicate-row policy after module default and request override are resolved. */
  duplicatePolicy?: ImportDuplicatePolicy;
  /** Rows matching a saved record: skip them or update the saved record (module-applied). */
  existingPolicy?: ImportExistingPolicy;
  /** Source-row duplicate diagnostics already removed from `rows` (skip policy). */
  preErrors?: Array<{ row: number; reason: string; kind?: "duplicate" }>;
  /** Rows submitted before duplicate filtering; keeps job progress/total aligned with the file. */
  originalTotal?: number;
  diagnostics?: Record<string, unknown>;
}

/** Resolves an explicit language or the first supported Accept-Language tag. */
export function resolveModuleImportLanguage(
  request: FastifyRequest,
  explicit?: string,
): AppLanguageCode {
  const header = request.headers["accept-language"];
  const raw = explicit?.trim() || (typeof header === "string" ? header : "");
  const first = raw.split(",")[0]?.trim().toLowerCase().split(/[-_]/)[0];
  return normalizeAppLanguage(first);
}

/**
 * Shared idempotent import enqueue. Callers validate authorization and their request body/file
 * first; this owns runner availability, tenant scope, idempotency, queueing and audit.
 */
export async function enqueueModuleCsvImport(
  request: FastifyRequest,
  reply: FastifyReply,
  options: ModuleCsvImportQueueOptions,
  input: ModuleCsvImportQueueInput,
): Promise<unknown> {
  const user = request.user as User;
  const jobs = getJobEnqueuer();
  if (!jobs.hasRunner(`${options.moduleId}:import`)) {
    return sendServiceUnavailable(
      reply,
      "CSV import is not available for this module on this deployment",
    );
  }

  const tenant = getRequestTenant();
  if (!tenant) return sendForbidden(reply);

  const label = input.label?.trim() || options.defaultLabel;
  const userId = String(user.id);
  const correlationId = getRequestAuditContext()?.correlationId;
  const sourceRowOffset = input.sourceRowOffset;
  const rowNumbers = input.rowNumbers;
  if (rowNumbers && rowNumbers.length !== input.rows.length) {
    throw new Error("Import rowNumbers must align with rows");
  }
  const language = input.language ?? resolveModuleImportLanguage(request);
  // Row numbers are diagnostic metadata: the same operation with the same rows and source
  // offset must reuse its idempotency digest across client versions that started sending them.
  // A non-default duplicate policy is part of the operation because it can change which rows land.
  const operationPayload = {
    rows: input.rows,
    sourceRowOffset,
    ...(input.duplicatePolicy && input.duplicatePolicy !== "allow"
      ? { duplicatePolicy: input.duplicatePolicy }
      : {}),
    ...(input.existingPolicy ? { existingPolicy: input.existingPolicy } : {}),
  };
  const digest = buildPayloadDigest(operationPayload);
  const importPayload = {
    rows: input.rows,
    label,
    viewerRole: user.role,
    language,
    correlationId,
    sourceRowOffset,
    ...(rowNumbers ? { rowNumbers } : {}),
    ...(input.existingPolicy ? { existingPolicy: input.existingPolicy } : {}),
    ...(input.preErrors && input.preErrors.length > 0 ? { preErrors: input.preErrors } : {}),
    ...(input.originalTotal !== undefined ? { originalTotal: input.originalTotal } : {}),
  };
  const respond = (job: BackgroundJobRecord) =>
    reply
      .status(202)
      .send({ job, ...(input.diagnostics ? { diagnostics: input.diagnostics } : {}) });

  const clientKey = input.idempotencyKey?.trim();
  let jobId: string;
  let existing: BackgroundJobRecord | null = null;

  if (clientKey) {
    jobId = buildBackgroundJobId(tenant, userId, clientKey);
    existing = await jobs.getUserJob(userId, jobId, tenant);
  } else {
    const deterministicKey = buildDeterministicJobKey({
      moduleId: options.moduleId,
      kind: "import",
      payload: operationPayload,
    });
    const deterministicJobId = buildBackgroundJobId(tenant, userId, deterministicKey);
    const deterministicExisting = await jobs.getUserJob(userId, deterministicJobId, tenant);

    if (
      deterministicExisting &&
      (deterministicExisting.status === "pending" || deterministicExisting.status === "running")
    ) {
      // Double-click/HTTP retry while the original import is still in flight.
      return respond(deterministicExisting);
    }

    // A completed/failed content-hash job has discarded its rows and delivered its result;
    // re-running the same file is a new operation, not a silent no-op.
    jobId = deterministicExisting ? buildBackgroundJobId(tenant, userId) : deterministicJobId;
  }

  if (existing) {
    const storedDigest = await jobs.getUserJobDigest(userId, jobId, tenant);
    if (!storedDigest || storedDigest !== digest) {
      return reply.status(409).send({
        type: "conflict",
        message:
          "This idempotency key was already used for a different import — start a new import",
      });
    }
    if (existing.status === "failed") {
      return respond(await jobs.retryFailedJob(tenant, userId, existing, importPayload));
    }
    // Pending/running or completed with the same operation payload: return the existing job.
    return respond(existing);
  }

  let job;
  try {
    job = await jobs.enqueueJob(
      tenant,
      userId,
      {
        id: jobId,
        moduleId: options.moduleId,
        kind: "import",
        status: "running",
        label,
        createdAt: new Date().toISOString(),
      },
      importPayload,
      digest,
    );
  } catch (err) {
    if (jobs.isJobLimitError(err)) {
      return reply
        .status(429)
        .send({ type: "background_job_limit", message: (err as Error).message });
    }
    if (jobs.isQueueUnavailable(err)) {
      return sendServiceUnavailable(reply, (err as Error).message);
    }
    throw err;
  }

  await recordModernAuditEvent({
    workspaceSubdomain: tenant,
    tableName: options.moduleId,
    recordId: job.id,
    actionType: mapActionStringToAuditType(options.queueAuditAction),
    realUserId: userId,
    newState: {
      summary: `Queued ${options.entityNoun} import (${input.originalTotal ?? input.rows.length} rows)`,
      action: options.queueAuditAction,
    },
  });

  return respond(job);
}
