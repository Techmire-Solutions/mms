import type { FastifyInstance } from "fastify";
import type { User } from "@mms/contracts";
import { resourceIdParamsSchema } from "@mms/contracts";
import { recordModernAuditEvent, mapActionStringToAuditType } from "@mms/be-core/audit";
import { ARTIFACT_RATE_LIMIT, createStrictRateLimitGuard } from "@mms/be-core/http/rate-limit";
import { enforceModuleAccess } from "../../middleware/requireTenantModule.js";
import { parseRequest, replyValidationError } from "../../lib/zodRequest.js";
import { getRequestTenant } from "../../lib/tenantContext.js";
import { sendDatabaseError, sendForbidden, sendNotFound } from "../../lib/httpErrors.js";
import { backgroundJobModuleAction } from "../../lib/backgroundJobModuleAccess.js";
import { getUserBackgroundJob } from "../../services/backgroundJobWorkerService.js";
import { cancelUserBackgroundJob } from "../../services/backgroundJobCancelService.js";

/**
 * Registers `POST /:id/cancel` on the background-jobs plugin. Queued jobs are removed from
 * BullMQ and marked cancelled immediately; running jobs receive a cooperative cancellation
 * request that the worker observes and acknowledges with a terminal `cancelled` event.
 */
export function registerBackgroundJobCancelRoute(fastify: FastifyInstance): void {
  const rateLimit =
    typeof fastify.createRateLimit === "function"
      ? createStrictRateLimitGuard(fastify, ARTIFACT_RATE_LIMIT)
      : null;
  const routeOptions = rateLimit ? { preHandler: rateLimit } : {};

  fastify.post("/:id/cancel", routeOptions, async (request, reply) => {
    const user = request.user as User;
    const params = parseRequest(resourceIdParamsSchema, request.params);
    if (!params.ok) return replyValidationError(reply, params.message);

    let job;
    try {
      job = await getUserBackgroundJob(String(user.id), params.data.id);
    } catch (err) {
      request.log.error(err, "Failed to load background job for cancellation");
      return sendDatabaseError(reply, "Failed to cancel background job", err);
    }
    if (!job) return sendNotFound(reply, "Job not found");
    if (
      !(await enforceModuleAccess(
        request,
        reply,
        job.moduleId,
        backgroundJobModuleAction(job.kind),
      ))
    ) {
      return;
    }

    const tenant = getRequestTenant();
    if (!tenant) return sendForbidden(reply);

    try {
      const result = await cancelUserBackgroundJob(tenant, String(user.id), job);
      if (!result.job) return sendNotFound(reply, "Job not found");
      if (result.outcome === "terminal") {
        return reply.status(409).send({
          type: "job_not_cancellable",
          message: `Job is already ${result.job.status}`,
          job: result.job,
        });
      }
      if (result.changed) {
        const action = `${job.moduleId}.${job.kind}.cancel`;
        await recordModernAuditEvent({
          workspaceSubdomain: tenant,
          tableName: job.moduleId,
          recordId: job.id,
          actionType: mapActionStringToAuditType(action),
          realUserId: String(user.id),
          newState: {
            summary:
              result.outcome === "cancelled"
                ? `Cancelled ${job.moduleId} ${job.kind} job`
                : `Requested cancellation of ${job.moduleId} ${job.kind} job`,
            action,
            jobKind: job.kind,
            outcome: result.outcome,
          },
        });
      }
      const status =
        result.outcome === "cancelled" || result.outcome === "already_cancelled" ? 200 : 202;
      return reply.status(status).send({ job: result.job });
    } catch (err) {
      request.log.error(err, "Failed to cancel background job");
      return sendDatabaseError(reply, "Failed to cancel background job", err);
    }
  });
}
