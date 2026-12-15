import multipart from "@fastify/multipart";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  CSV_IMPORT_MAX_BATCH_DEFAULT,
  getModuleTransferSchema,
  importDuplicatePolicySchema,
  type ImportDuplicatePolicy,
  type User,
} from "@mms/contracts";
import { getJobEnqueuer } from "../../jobs/jobEnqueuer.js";
import { sendForbidden, sendServiceUnavailable } from "../errors/index.js";
import { parseRequest, replyValidationError } from "./zodRequest.js";
import { enqueueModuleCsvImport, resolveModuleImportLanguage } from "./moduleCsvImportEnqueue.js";
import { resolveModuleCsvImportDuplicates } from "./moduleCsvImportPolicy.js";
import { parseModuleCsvImportFile } from "./moduleCsvImportFileParser.js";
import type { RegisterModuleCsvImportRoutesOptions } from "./registerModuleCsvImportRoutes.js";

const IMPORT_FILE_MAX_BYTES = 10 * 1024 * 1024;
const IMPORT_FILE_FIELD_SIZE = 1 * 1024 * 1024;
const ALLOWED_FIELDS = new Set(["label", "idempotencyKey", "language", "duplicatePolicy"]);

function httpErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  return typeof statusCode === "number" && statusCode >= 400 && statusCode < 500
    ? statusCode
    : undefined;
}

/**
 * Register `POST /import/file` — server-side multipart CSV/XLSX ingestion.
 *
 * The multipart plugin is encapsulated in a child plugin so matrix JSON import routes keep
 * their existing parser and limits. Header/mapping row diagnostics are returned with the
 * queued job; fatal structural errors reject the upload before anything is enqueued.
 */
export function registerModuleCsvImportFileRoute(
  fastify: FastifyInstance,
  options: RegisterModuleCsvImportRoutesOptions,
  preHandlers: Array<(request: FastifyRequest, reply: FastifyReply) => Promise<void>>,
): void {
  fastify.register(async (instance) => {
    if (!instance.hasRequestDecorator("isMultipart")) {
      await instance.register(multipart, {
        limits: {
          fileSize: IMPORT_FILE_MAX_BYTES,
          files: 1,
          parts: 5,
          fieldSize: IMPORT_FILE_FIELD_SIZE,
        },
      });
    }

    const routeOptions = {
      bodyLimit: IMPORT_FILE_MAX_BYTES + IMPORT_FILE_FIELD_SIZE,
      ...(preHandlers.length > 0 ? { preHandler: preHandlers } : {}),
    };

    instance.post("/import/file", routeOptions, async (request, reply) => {
      const user = request.user as User;
      if (!options.canWrite(user)) return sendForbidden(reply);
      if (!request.isMultipart()) {
        return reply.status(415).send({
          type: "unsupported_media_type",
          message: "Upload the import file as multipart/form-data in the 'file' field.",
        });
      }

      const jobs = getJobEnqueuer();
      if (!jobs.hasRunner(`${options.moduleId}:import`)) {
        return sendServiceUnavailable(
          reply,
          "CSV import is not available for this module on this deployment",
        );
      }
      const schema = getModuleTransferSchema<Record<string, unknown>>(options.moduleId);
      if (!schema) {
        return sendServiceUnavailable(
          reply,
          "Server-side file import is not available for this module on this deployment",
        );
      }

      let fileBuffer: Buffer | null = null;
      let filename = "";
      const fields: Record<string, string> = {};
      try {
        for await (const part of request.parts()) {
          if (part.type === "file") {
            if (part.fieldname !== "file" || fileBuffer) {
              return replyValidationError(reply, "Upload exactly one file in the 'file' field");
            }
            filename = part.filename;
            fileBuffer = await part.toBuffer();
          } else {
            if (!ALLOWED_FIELDS.has(part.fieldname)) {
              return replyValidationError(reply, `Unexpected form field "${part.fieldname}"`);
            }
            if (fields[part.fieldname] !== undefined) {
              return replyValidationError(reply, `Duplicate form field "${part.fieldname}"`);
            }
            fields[part.fieldname] =
              typeof part.value === "string" ? part.value : String(part.value);
          }
        }
      } catch (error) {
        const statusCode = httpErrorStatus(error);
        if (statusCode) {
          return reply.status(statusCode).send({
            type: statusCode === 413 ? "payload_too_large" : "validation_error",
            message: error instanceof Error ? error.message : "Invalid multipart upload",
          });
        }
        throw error;
      }

      if (!fileBuffer) return replyValidationError(reply, "Import file is required");
      const language = resolveModuleImportLanguage(request, fields.language);
      const parsed = await parseModuleCsvImportFile({
        buffer: fileBuffer,
        filename,
        schema,
        language,
        maxRows: CSV_IMPORT_MAX_BATCH_DEFAULT,
      });
      if (!parsed.ok) {
        return replyValidationError(reply, parsed.message, {
          details: {
            ...(parsed.errors.length > 0 ? { errors: parsed.errors } : {}),
            ...(parsed.missingHeaders ? { missingHeaders: parsed.missingHeaders } : {}),
            ...(parsed.headerErrors ? { headerErrors: parsed.headerErrors } : {}),
            ...(parsed.unexpectedHeaders ? { unexpectedHeaders: parsed.unexpectedHeaders } : {}),
            ...(parsed.warnings && parsed.warnings.length > 0 ? { warnings: parsed.warnings } : {}),
          },
        });
      }
      if (parsed.data.rows.length === 0) {
        return replyValidationError(reply, "The file has no importable rows.", {
          details: {
            ...(parsed.data.rowErrors.length > 0
              ? { rowErrors: parsed.data.rowErrors.slice(0, 500) }
              : {}),
            ...(parsed.data.unexpectedHeaders.length > 0
              ? { unexpectedHeaders: parsed.data.unexpectedHeaders }
              : {}),
            ...(parsed.data.warnings.length > 0 ? { warnings: parsed.data.warnings } : {}),
          },
        });
      }

      const bodyParsed = parseRequest(options.bodySchema, {
        rows: parsed.data.rows,
        ...(fields.label !== undefined ? { label: fields.label } : {}),
        ...(fields.idempotencyKey !== undefined ? { idempotencyKey: fields.idempotencyKey } : {}),
        sourceRowOffset: 0,
      });
      if (!bodyParsed.ok) return replyValidationError(reply, bodyParsed.message);
      const validated = bodyParsed.data as {
        rows: unknown[];
        label?: string;
        idempotencyKey?: string;
      };
      if (validated.rows.length !== parsed.data.rowNumbers.length) {
        return sendServiceUnavailable(
          reply,
          "Server-side file import is unavailable for this module on this deployment",
        );
      }

      let duplicatePolicy: ImportDuplicatePolicy = schema.duplicatePolicy;
      if (fields.duplicatePolicy !== undefined) {
        const parsedPolicy = importDuplicatePolicySchema.safeParse(fields.duplicatePolicy);
        if (!parsedPolicy.success) {
          return replyValidationError(reply, "duplicatePolicy must be one of: allow, skip, reject");
        }
        duplicatePolicy = parsedPolicy.data;
      }
      const policy = resolveModuleCsvImportDuplicates<Record<string, unknown>>({
        rows: validated.rows as Record<string, unknown>[],
        rowNumbers: parsed.data.rowNumbers,
        sourceRowOffset: 0,
        policy: duplicatePolicy,
        ...(schema.duplicateKey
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
      const diagnostics = {
        ...(parsed.data.rowErrors.length > 0
          ? { rowErrors: parsed.data.rowErrors.slice(0, 500) }
          : {}),
        ...(resolved.duplicates.length > 0 ? { duplicateRows: resolved.duplicates } : {}),
        ...(parsed.data.unexpectedHeaders.length > 0
          ? { unexpectedHeaders: parsed.data.unexpectedHeaders }
          : {}),
        ...(parsed.data.warnings.length > 0 ? { warnings: parsed.data.warnings } : {}),
      };
      return enqueueModuleCsvImport(request, reply, options, {
        rows: resolved.rows,
        sourceRowOffset: 0,
        ...(resolved.rowNumbers ? { rowNumbers: resolved.rowNumbers } : {}),
        label: validated.label,
        idempotencyKey: validated.idempotencyKey,
        language,
        duplicatePolicy,
        ...(resolved.preErrors ? { preErrors: resolved.preErrors } : {}),
        ...(resolved.originalTotal !== undefined ? { originalTotal: resolved.originalTotal } : {}),
        ...(Object.keys(diagnostics).length > 0 ? { diagnostics } : {}),
      });
    });
  });
}
