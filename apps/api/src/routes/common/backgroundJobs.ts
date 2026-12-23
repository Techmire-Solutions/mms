import { Readable } from "node:stream";
import { type FastifyInstance, type FastifyPluginOptions } from "fastify";
import type { User } from "@mms/contracts";
import { authenticateTenant } from "../../middleware/authenticate.js";
import { parseRequest, replyValidationError } from "../../lib/zodRequest.js";
import { sendDatabaseError, sendForbidden, sendNotFound } from "../../lib/httpErrors.js";
import { getRequestTenant } from "../../lib/tenantContext.js";
import { recordModernAuditEvent, mapActionStringToAuditType } from "@mms/be-core/audit";
import { ARTIFACT_RATE_LIMIT, createStrictRateLimitGuard } from "@mms/be-core/http/rate-limit";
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
import { patchJob } from "../../services/backgroundJobPatch.js";
import {
  describeExportArtifactRegistry,
  missingExportArtifactMessage,
} from "../../services/exportArtifactDiagnostics.js";
import { readStreamFromStorage } from "../../config/storage.js";
import { enforceModuleAccess } from "../../middleware/requireTenantModule.js";
import { applyPrivateDownloadHeaders } from "@mms/be-core/http";
import { registerBackgroundJobCancelRoute } from "./registerBackgroundJobCancelRoute.js";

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
  const downloadRateLimit =
    typeof fastify.createRateLimit === "function"
      ? createStrictRateLimitGuard(fastify, ARTIFACT_RATE_LIMIT)
      : null;
  const downloadRouteOptions = downloadRateLimit ? { preHandler: downloadRateLimit } : {};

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

  fastify.get("/:id/download", downloadRouteOptions, async (request, reply) => {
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
      return sendNotFound(reply, missingExportArtifactMessage("job-missing"));
    }
    if (!(await enforceModuleAccess(request, reply, job.moduleId, "export"))) return;
    const tenant = getRequestTenant();
    if (!tenant) return sendForbidden(reply);
    let payload: NodeJS.ReadableStream | Buffer | string;
    let contentType: string;
    const clearDownload = () =>
      patchJob(tenant, String(user.id), job.id, { hasDownload: false }).catch(() => undefined);
    try {
      const artifact = await getExportArtifact(String(user.id), params.data.id);
      if (!artifact) {
        // Name the failing step in the response: the user sees it in the toast without log access.
        const registry = await describeExportArtifactRegistry(String(user.id)).catch(() => null);
        request.log.warn(
          { jobId: params.data.id, jobStatus: job.status, registry },
          "Export download: no artifact registered for job",
        );
        await clearDownload();
        return sendNotFound(reply, missingExportArtifactMessage("unregistered", registry));
      }

      const filename = artifact.filename || "contacts-export.csv";
      const lowerFilename = filename.toLowerCase();
      const defaultType = lowerFilename.endsWith(".vcf")
        ? "text/vcard; charset=utf-8"
        : lowerFilename.endsWith(".json")
          ? "application/json; charset=utf-8"
          : lowerFilename.endsWith(".xlsx")
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "text/csv; charset=utf-8";
      contentType = artifact.contentType || defaultType;

      await recordModernAuditEvent({
        workspaceSubdomain: tenant,
        tableName: job.moduleId,
        recordId: job.id,
        actionType: mapActionStringToAuditType(`${job.moduleId}.export.download`),
        realUserId: String(user.id),
        newState: {
          summary: "Downloaded export artifact",
          action: `${job.moduleId}.export.download`,
          jobKind: job.kind,
          contentType,
        },
      });

      // Streamed (keyed) artifacts are served straight from blob storage without
      // re-buffering the file in memory; inline artifacts are sent as a UTF-8 Buffer.
      if (artifact.key && artifact.storageType) {
        try {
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
        } catch (streamErr) {
          if (isMissingStorageObjectError(streamErr) && typeof artifact.content === "string") {
            payload = Buffer.from(artifact.content, "utf8");
          } else {
            throw streamErr;
          }
        }
      } else {
        payload = Buffer.from(typeof artifact.content === "string" ? artifact.content : "", "utf8");
      }

      applyPrivateDownloadHeaders(reply, { contentType, filename, checksum: artifact.sha256 });
      return reply.send(payload);
    } catch (err) {
      reply.header("Content-Type", "application/json; charset=utf-8");
      if (isMissingStorageObjectError(err)) {
        request.log.warn(
          { jobId: params.data.id, err },
          "Export download: artifact blob missing from storage",
        );
        await clearDownload();
        return sendNotFound(reply, missingExportArtifactMessage("storage-missing"));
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
      const current = await getUserBackgroundJob(String(user.id), params.data.id);
      if (!current) return sendNotFound(reply, "Job not found");
      if (current.status === "pending" || current.status === "running") {
        return reply.status(409).send({
          type: "job_active",
          message: "Cancel the job before dismissing it",
        });
      }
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

  registerBackgroundJobCancelRoute(fastify);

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
