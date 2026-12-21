import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodTypeAny } from "zod";
import {
  csvImportPreflightBodySchema,
  DEFAULT_IMPORT_DUPLICATE_POLICY,
  getModuleTransferSchema,
  validateImportRows,
  type ImportDuplicatePolicy,
  type ImportExistingPolicy,
  type User,
} from "@mms/contracts";
import { getRequestTenant } from "../tenantContext.js";
import { sendForbidden, sendServiceUnavailable } from "../errors/index.js";
import { ARTIFACT_RATE_LIMIT, createStrictRateLimitGuard } from "../rate-limit/index.js";
import { parseRequest, replyValidationError } from "./zodRequest.js";
import { getJobEnqueuer } from "../../jobs/jobEnqueuer.js";
import { enqueueModuleCsvImport } from "./moduleCsvImportEnqueue.js";
import { resolveModuleCsvImportDuplicates } from "./moduleCsvImportPolicy.js";
import { registerModuleCsvImportFileRoute } from "./registerModuleCsvImportFileRoute.js";

export type RegisterModuleCsvImportRoutesOptions = {
  /** Additional preHandler; the shared artifact rate limit is applied first by default. */
  preHandler?: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  /** Override or disable the default artifact enqueue rate limit. */
  rateLimit?: Parameters<typeof createStrictRateLimitGuard>[1] | false;
  canWrite: (user: User) => boolean;
  bodySchema: ZodTypeAny;
  moduleId: string;
  defaultLabel: string;
  /** Singular entity noun for audit copy, e.g. `student` / `contact`. */
  entityNoun: string;
  /** Audit action prefix, e.g. `student.import`. */
  queueAuditAction: string;
  bodyLimit?: number;
  /** Optional read-only preflight endpoint; rows are validated with the manifest row schema. */
  preflight?: {
    rowSchema: ZodTypeAny;
    /**
     * Optional domain-level dry run. When supplied it owns the response, including
     * schema validation and any row-number remapping; the default manifest-schema
     * validation is bypassed.
     */
    validate?: (
      rows: unknown[],
      context: {
        sourceRowOffset: number;
        tenant: string;
        user: User;
        request: FastifyRequest;
      },
    ) => Promise<object> | object;
    maxBatch?: number;
    bodyLimit?: number;
  };
};

/**
 * Register POST `/import` for a module.
 *
 * This is the single implementation shared by every grid-transfer module. The
 * app-specific job runtime is injected through `JobEnqueuer`, so modules never
 * import app services and never carry their own copy of these route semantics.
 */
export function registerModuleCsvImportRoutes(
  fastify: FastifyInstance,
  options: RegisterModuleCsvImportRoutesOptions,
): void {
  const bodyLimit = options.bodyLimit ?? 2 * 1024 * 1024;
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
  const routeOptions =
    routePreHandlers.length > 0 ? { bodyLimit, preHandler: routePreHandlers } : { bodyLimit };

  fastify.post("/import", routeOptions, async (request, reply) => {
    const user = request.user as User;
    if (!options.canWrite(user)) return sendForbidden(reply);

    // Validate the document before the capability check: a malformed body is a 400 whatever this
    // deployment can run, and answering 503 first hid a wrong blueprint behind "not available"
    // (the obligations import schema described the tasks document — audit T5).
    const parsed = parseRequest(options.bodySchema, request.body);
    if (!parsed.ok) return replyValidationError(reply, parsed.message);

    const data = parsed.data as {
      rows: unknown[];
      label?: string;
      idempotencyKey?: string;
      sourceRowOffset?: number;
      rowNumbers?: number[];
      duplicatePolicy?: ImportDuplicatePolicy;
      existingPolicy?: ImportExistingPolicy;
    };
    if (data.rowNumbers && data.rowNumbers.length !== data.rows.length) {
      return replyValidationError(reply, "rowNumbers must align with rows");
    }

    const schema = getModuleTransferSchema<Record<string, unknown>>(options.moduleId);
    const duplicatePolicy =
      data.duplicatePolicy ?? schema?.duplicatePolicy ?? DEFAULT_IMPORT_DUPLICATE_POLICY;
    const sourceRowOffset = data.sourceRowOffset ?? 0;
    const policy = resolveModuleCsvImportDuplicates<Record<string, unknown>>({
      rows: data.rows as Record<string, unknown>[],
      ...(data.rowNumbers ? { rowNumbers: data.rowNumbers } : {}),
      sourceRowOffset,
      policy: duplicatePolicy,
      ...(schema?.duplicateKey
        ? {
            duplicateKey: (row: Record<string, unknown>) => schema.duplicateKey!(row),
          }
        : {}),
    });
    if (!policy.ok) {
      return replyValidationError(reply, policy.message, {
        details: { duplicateRows: policy.duplicates },
      });
    }
    const resolved = policy.data;
    return enqueueModuleCsvImport(request, reply, options, {
      rows: resolved.rows,
      sourceRowOffset,
      ...(resolved.rowNumbers ? { rowNumbers: resolved.rowNumbers } : {}),
      label: data.label,
      idempotencyKey: data.idempotencyKey,
      duplicatePolicy,
      ...(data.existingPolicy ? { existingPolicy: data.existingPolicy } : {}),
      ...(resolved.preErrors ? { preErrors: resolved.preErrors } : {}),
      ...(resolved.originalTotal !== undefined ? { originalTotal: resolved.originalTotal } : {}),
      ...(resolved.duplicates.length > 0
        ? { diagnostics: { duplicateRows: resolved.duplicates } }
        : {}),
    });
  });

  if (options.preflight) {
    const preflight = options.preflight;
    const preflightBodyLimit = preflight.bodyLimit ?? bodyLimit;
    const preflightOptions =
      routePreHandlers.length > 0
        ? { bodyLimit: preflightBodyLimit, preHandler: routePreHandlers }
        : { bodyLimit: preflightBodyLimit };

    fastify.post("/import/preflight", preflightOptions, async (request, reply) => {
      const user = request.user as User;
      if (!options.canWrite(user)) return sendForbidden(reply);

      const parsed = parseRequest(csvImportPreflightBodySchema(preflight.maxBatch), request.body);
      if (!parsed.ok) return replyValidationError(reply, parsed.message);

      const jobs = getJobEnqueuer();
      if (!jobs.hasRunner(`${options.moduleId}:import`)) {
        return sendServiceUnavailable(
          reply,
          "CSV import is not available for this module on this deployment",
        );
      }

      const tenant = getRequestTenant();
      if (!tenant) return sendForbidden(reply);

      const data = parsed.data as { rows: unknown[]; sourceRowOffset?: number };
      const sourceRowOffset = data.sourceRowOffset ?? 0;
      if (preflight.validate) {
        return reply.send(
          await preflight.validate(data.rows, {
            sourceRowOffset,
            tenant,
            user,
            request,
          }),
        );
      }
      const validation = validateImportRows(data.rows, preflight.rowSchema);
      const errors = validation.errors.map((error) => ({
        row: sourceRowOffset + error.row,
        reason: error.reason,
      }));

      return reply.send({
        total: data.rows.length,
        valid: validation.valid.length,
        invalid: errors.length,
        errors: errors.slice(0, 500),
        preview: validation.valid.slice(0, 20),
      });
    });
  }

  registerModuleCsvImportFileRoute(fastify, options, routePreHandlers);
}
