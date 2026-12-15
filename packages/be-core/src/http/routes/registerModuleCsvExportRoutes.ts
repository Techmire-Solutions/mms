import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodTypeAny } from "zod";
import {
  isSystemMetadataKey,
  moduleExportAuditBodySchema,
  type ExportFormat,
  type User,
} from "@mms/contracts";
import { getRequestAuditContext, getRequestTenant } from "../tenantContext.js";
import { ForbiddenError, sendForbidden, sendServiceUnavailable } from "../errors/index.js";
import { ARTIFACT_RATE_LIMIT, createStrictRateLimitGuard } from "../rate-limit/index.js";
import { parseRequest, replyValidationError } from "./zodRequest.js";
import { recordModernAuditEvent, mapActionStringToAuditType } from "../../audit/index.js";
import { getJobEnqueuer, normalizeExportQuery } from "../../jobs/jobEnqueuer.js";

export type RegisterModuleCsvExportRoutesOptions = {
  /** Optional preHandler (rate limit) — exports enqueue heavy background work. */
  preHandler?: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  /** Override or disable the default artifact enqueue rate limit. */
  rateLimit?: Parameters<typeof createStrictRateLimitGuard>[1] | false;
  canRead: (user: User) => boolean;
  canDeleteTrash: (user: User) => boolean;
  bodySchema: ZodTypeAny;
  /**
   * Non-CSV formats this module can stream. When JSON/XLSX is declared, the shared
   * `POST /export` endpoint is registered and `/export/csv` remains CSV-only.
   */
  formats?: readonly ExportFormat[];
  moduleId: string;
  defaultLabel: string;
  /** Singular entity noun for audit copy, e.g. `contact` / `student`. */
  entityNoun: string;
  /** Audit action prefixes, e.g. `contact.export` / `student.export`. */
  exportAuditAction: string;
  queueAuditAction: string;
  exportAuditSchema?: ZodTypeAny;
  /**
   * Register the legacy client-initiated `/export-audit` endpoint. When the
   * module's queue path already writes an authoritative audit row, a caller can
   * still forge the client-supplied count/scope — callers that do not need the
   * duplicate row pass `false` (C-09).
   * @default true
   */
  registerExportAudit?: boolean;
  /**
   * Server-side scope overrides merged into the export query after normalization.
   * Used by modules whose rows must be limited to the caller's authorization scope
   * (e.g. Students section scope). Throw `ForbiddenError` to reject the request
   * (for example when an explicit id selection contains no permitted rows).
   */
  resolveQueryScope?: (args: {
    user: User;
    request: FastifyRequest;
    query: Record<string, unknown>;
  }) => Promise<Record<string, unknown> | undefined> | Record<string, unknown> | undefined;
};

/**
 * Register POST `/export/csv` (+ optional `POST /export` when the module declares
 * JSON/XLSX formats, + optional POST `/export-audit`) for a module.
 *
 * This is the single implementation shared by every grid-transfer module. The
 * app-specific job runtime is injected through `JobEnqueuer`, so modules never
 * import app services and never carry their own copy of these route semantics.
 */
export function registerModuleCsvExportRoutes(
  fastify: FastifyInstance,
  options: RegisterModuleCsvExportRoutesOptions,
): void {
  const exportAuditSchema = options.exportAuditSchema ?? moduleExportAuditBodySchema;
  const rateLimitOption =
    options.rateLimit === false ? null : (options.rateLimit ?? ARTIFACT_RATE_LIMIT);
  const rateLimitGuard =
    rateLimitOption && typeof fastify.createRateLimit === "function"
      ? createStrictRateLimitGuard(fastify, rateLimitOption)
      : null;
  const routePreHandlers: Array<(request: FastifyRequest, reply: FastifyReply) => Promise<void>> =
    [];
  if (rateLimitGuard) routePreHandlers.push(rateLimitGuard);
  if (options.preHandler) routePreHandlers.push(options.preHandler);
  const routeOptions = routePreHandlers.length > 0 ? { preHandler: routePreHandlers } : {};

  const handleExport = async (
    request: FastifyRequest,
    reply: FastifyReply,
    forcedFormat?: ExportFormat,
    allowedFormats?: readonly ExportFormat[],
  ): Promise<unknown> => {
    const user = request.user as User;
    if (!options.canRead(user)) return sendForbidden(reply);

    const parsed = parseRequest(options.bodySchema, request.body);
    if (!parsed.ok) return replyValidationError(reply, parsed.message);

    const data = parsed.data as {
      query?: Record<string, unknown>;
      ids?: Array<string | number>;
      columns?: Array<{ id: string; label?: string }>;
      filename?: string;
      label?: string;
      language?: string;
      format?: ExportFormat;
      idempotencyKey?: string;
    };

    const format: ExportFormat = forcedFormat ?? data.format ?? "csv";
    if (forcedFormat && data.format && data.format !== forcedFormat) {
      return replyValidationError(
        reply,
        `Use POST /export with format "${data.format}" instead of the CSV-only endpoint`,
      );
    }
    if (!forcedFormat && allowedFormats && !allowedFormats.includes(format)) {
      return replyValidationError(
        reply,
        `Export format "${format}" is not available for this module`,
      );
    }

    const allowDeleted = options.canDeleteTrash(user);
    const query = normalizeExportQuery(data.query, allowDeleted);
    if (data.ids && data.ids.length > 0) {
      query.includeIds = data.ids.map(String);
    }

    if (options.resolveQueryScope) {
      try {
        const scopeOverrides = await options.resolveQueryScope({ user, request, query });
        if (scopeOverrides) Object.assign(query, scopeOverrides);
      } catch (err) {
        if (err instanceof ForbiddenError) return sendForbidden(reply, err.message);
        throw err;
      }
    }

    const safeColumns = data.columns
      ? data.columns.filter(
          (c) => !isSystemMetadataKey(c.id) && (!c.label || !isSystemMetadataKey(c.label)),
        )
      : undefined;

    const jobs = getJobEnqueuer();
    // A route must never accept a job the worker cannot run: without this the request answered 202
    // and the job dead-lettered three attempts later (attendance had no export runner at all).
    if (!jobs.hasRunner(`${options.moduleId}:export`)) {
      return sendServiceUnavailable(
        reply,
        "Export is not available for this module on this deployment",
      );
    }

    const label = data.label?.trim() || options.defaultLabel;
    let job;
    try {
      job = await jobs.enqueueCsvExport({
        tenant: getRequestTenant()!,
        userId: String(user.id),
        moduleId: options.moduleId,
        label,
        query,
        columns: safeColumns,
        filename: data.filename,
        format,
        language: data.language,
        viewerRole: user.role,
        allowDeleted,
        idempotencyKey: data.idempotencyKey,
        correlationId: getRequestAuditContext()?.correlationId,
      });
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
      workspaceSubdomain: getRequestTenant() ?? "unknown",
      tableName: options.moduleId,
      recordId: job.id,
      actionType: mapActionStringToAuditType(options.queueAuditAction),
      realUserId: String(user.id),
      newState: {
        summary: `Queued ${options.entityNoun} export`,
        action: options.queueAuditAction,
      },
    });
    return reply.status(202).send({ job });
  };

  fastify.post("/export/csv", routeOptions, (request, reply) =>
    handleExport(request, reply, "csv"),
  );
  if (options.formats?.some((format) => format !== "csv")) {
    fastify.post("/export", routeOptions, (request, reply) =>
      handleExport(request, reply, undefined, options.formats),
    );
  }

  if (options.registerExportAudit !== false) {
    fastify.post("/export-audit", async (request, reply) => {
      const user = request.user as User;
      if (!options.canRead(user)) return sendForbidden(reply);

      const parsed = parseRequest(exportAuditSchema, request.body);
      if (!parsed.ok) return replyValidationError(reply, parsed.message);

      const data = parsed.data as {
        count: number;
        scope?: "all" | "filtered" | "selection";
      };
      const scope = data.scope ?? "filtered";
      await recordModernAuditEvent({
        workspaceSubdomain: getRequestTenant() ?? "unknown",
        tableName: options.moduleId,
        recordId: options.moduleId,
        actionType: mapActionStringToAuditType(options.exportAuditAction),
        realUserId: String(user.id),
        newState: {
          summary: `Exported ${data.count} ${options.entityNoun}(s) (${scope})`,
          action: options.exportAuditAction,
        },
      });
      return reply.send({ success: true });
    });
  }
}
