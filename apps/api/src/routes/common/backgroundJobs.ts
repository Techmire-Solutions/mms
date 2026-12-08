import { Readable } from "node:stream";
import { type FastifyInstance, type FastifyPluginOptions } from "fastify";
import type { User } from "@mms/contracts";
import { authenticateTenant } from "../../middleware/authenticate.js";
import { parseRequest, replyValidationError } from "../../lib/zodRequest.js";
import { sendDatabaseError, sendNotFound } from "../../lib/httpErrors.js";
import { resourceIdParamsSchema, backgroundJobUpsertSchema } from "@mms/contracts";
import {
  clearFinishedUserBackgroundJobs,
  dismissUserBackgroundJob,
  listUserBackgroundJobs,
  upsertUserBackgroundJob,
} from "../../services/backgroundJobService.js";
import {
  deleteExportArtifact,
  deleteExportArtifacts,
  getExportArtifact,
} from "../../services/exportArtifactService.js";
import { getUserBackgroundJob } from "../../services/backgroundJobWorkerService.js";
import { readStreamFromStorage } from "../../config/storage.js";
import { enforceModuleAccess } from "../../middleware/requireTenantModule.js";
import { buildContentDisposition } from "@mms/be-core/http/contentDisposition";

function isMissingStorageObjectError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  const name = (err as { name?: unknown }).name;
  const statusCode = (err as { $metadata?: { httpStatusCode?: unknown } }).$metadata
    ?.httpStatusCode;
  return code === "ENOENT" || name === "NoSuchKey" || name === "NotFound" || statusCode === 404;
}

export default async function backgroundJobRoutes(
  fastify: FastifyInstance,
  _options: FastifyPluginOptions,
): Promise<void> {
  fastify.addHook("preHandler", authenticateTenant);

  fastify.get("/", async (request, reply) => {
    const user = request.user as User;
    try {
      const jobs = await listUserBackgroundJobs(String(user.id));
      return reply.send({ jobs });
    } catch (err) {
      request.log.error(err, "Failed to list background jobs");
      return sendDatabaseError(reply, "Failed to list background jobs", err);
    }
  });

  fastify.get("/:id/download", async (request, reply) => {
    const user = request.user as User;
    const params = parseRequest(resourceIdParamsSchema, request.params);
    if (!params.ok) return replyValidationError(reply, params.message);
    // Artifacts hold module data: re-check the owning module before serving.
    let job: Awaited<ReturnType<typeof getUserBackgroundJob>>;
    try {
      job = await getUserBackgroundJob(String(user.id), params.data.id);
    } catch (err) {
      request.log.error(err, "Failed to load background job for download");
      return sendDatabaseError(reply, "Failed to download export", err);
    }
    if (!job) {
      request.log.warn({ jobId: params.data.id }, "Export download: job not found for user");
      return sendNotFound(reply, "Export file not found or expired");
    }
    if (!(await enforceModuleAccess(request, reply, job.moduleId, "export"))) return;
    let payload: NodeJS.ReadableStream | Buffer | string;
    let contentType: string;
    try {
      const artifact = await getExportArtifact(String(user.id), params.data.id);
      if (!artifact) {
        request.log.warn(
          { jobId: params.data.id, jobStatus: job.status },
          "Export download: no artifact registered for job",
        );
        return sendNotFound(reply, "Export file not found or expired");
      }

      const filename = artifact.filename || "contacts-export.csv";
      const defaultType = filename.toLowerCase().endsWith(".vcf")
        ? "text/vcard; charset=utf-8"
        : "text/csv; charset=utf-8";
      contentType = artifact.contentType || defaultType;

      // Streamed (keyed) artifacts are served straight from blob storage without
      // re-buffering the file in memory; inline artifacts are sent as a UTF-8 Buffer.
      if (artifact.key && artifact.storageType) {
        const source = await readStreamFromStorage(artifact.key, artifact.storageType);
        if (
          Buffer.isBuffer(source) ||
          typeof source === "string" ||
          typeof (source as NodeJS.ReadableStream)?.pipe === "function"
        ) {
          payload = source;
        } else if (
          source &&
          typeof (source as unknown as { getReader?: unknown }).getReader === "function"
        ) {
          payload = Readable.fromWeb(source as never);
        } else {
          payload = Buffer.from(
            typeof artifact.content === "string" ? artifact.content : "",
            "utf8",
          );
        }
      } else {
        payload = Buffer.from(typeof artifact.content === "string" ? artifact.content : "", "utf8");
      }

      reply.header("Content-Type", contentType);
      reply.header("Content-Disposition", buildContentDisposition(filename));
      return reply.send(payload);
    } catch (err) {
      reply.header("Content-Type", "application/json; charset=utf-8");
      if (isMissingStorageObjectError(err)) {
        request.log.warn(
          { jobId: params.data.id, err },
          "Export download: artifact blob missing from storage",
        );
        return sendNotFound(reply, "Export file not found or expired");
      }
      request.log.error(err, "Failed to stream export artifact");
      return sendDatabaseError(reply, "Failed to download export", err);
    }
  });

  fastify.get("/:id", async (request, reply) => {
    const user = request.user as User;
    const params = parseRequest(resourceIdParamsSchema, request.params);
    if (!params.ok) return replyValidationError(reply, params.message);
    try {
      const job = await getUserBackgroundJob(String(user.id), params.data.id);
      if (!job) {
        return sendNotFound(reply, "Job not found");
      }
      return reply.send({ job });
    } catch (err) {
      request.log.error(err, "Failed to load background job");
      return sendDatabaseError(reply, "Failed to load background job", err);
    }
  });

  fastify.put("/:id", async (request, reply) => {
    const user = request.user as User;
    const params = parseRequest(resourceIdParamsSchema, request.params);
    if (!params.ok) return replyValidationError(reply, params.message);
    const parsed = parseRequest(backgroundJobUpsertSchema, request.body);
    if (!parsed.ok) return replyValidationError(reply, parsed.message);
    if (parsed.data.id !== params.data.id) {
      return replyValidationError(reply, "Job id mismatch");
    }
    try {
      // Never let a client overwrite a job it does not own: the upsert keys on the id alone.
      const owned = await getUserBackgroundJob(String(user.id), params.data.id);
      if (!owned) return sendNotFound(reply, "Job not found");
      const job = await upsertUserBackgroundJob(String(user.id), parsed.data);
      return reply.send({ job });
    } catch (err) {
      request.log.error(err, "Failed to save background job");
      return sendDatabaseError(reply, "Failed to save background job", err);
    }
  });

  fastify.delete("/:id", async (request, reply) => {
    const user = request.user as User;
    const params = parseRequest(resourceIdParamsSchema, request.params);
    if (!params.ok) return replyValidationError(reply, params.message);
    try {
      const ownerId = await dismissUserBackgroundJob(String(user.id), params.data.id);
      if (!ownerId) {
        return sendNotFound(reply, "Job not found");
      }
      await deleteExportArtifact(ownerId, params.data.id);
      return reply.send({ success: true });
    } catch (err) {
      request.log.error(err, "Failed to dismiss background job");
      return sendDatabaseError(reply, "Failed to dismiss background job", err);
    }
  });

  fastify.post("/clear-finished", async (request, reply) => {
    const user = request.user as User;
    try {
      const removedIds = await clearFinishedUserBackgroundJobs(String(user.id));
      await deleteExportArtifacts(String(user.id), removedIds);
      return reply.send({ success: true, removed: removedIds.length });
    } catch (err) {
      request.log.error(err, "Failed to clear background jobs");
      return sendDatabaseError(reply, "Failed to clear background jobs", err);
    }
  });
}
