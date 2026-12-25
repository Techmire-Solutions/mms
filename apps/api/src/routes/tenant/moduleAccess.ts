import type { FastifyPluginAsync } from "fastify";
import {
  getPermissionsForRole,
  moduleAccessContract,
  type ModuleAccessResponse,
  type User,
} from "@mms/contracts";
import { getUserRoleCatalog } from "@mms/be-core/rbac";
import { resolveCurrentTenantRole } from "../../lib/currentTenantRole.js";
import { loadModuleAvailability } from "../../lib/moduleAvailabilityService.js";
import { authenticateTenant } from "../../middleware/authenticate.js";
import { sendForbidden } from "../../lib/httpErrors.js";
import { logger } from "../../lib/logger.js";

/**
 * Authoritative module availability (platform grant + tenant enablement) for the
 * signed-in workspace, plus the caller's own permissions — `moduleAccessContract.get`.
 * Non-module route: every tenant user needs it to render navigation. It only decides
 * what a client shows; `registerModuleAccess` re-enforces both on every module request.
 */
const moduleAccessRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("preHandler", authenticateTenant);

  fastify.get(moduleAccessContract.get.path, async (request, reply) => {
    const tenant = request.tenant?.id;
    if (!tenant) return sendForbidden(reply, "Missing tenant context");
    try {
      const user = request.user as User | undefined;
      const [modules, role] = await Promise.all([
        loadModuleAvailability(tenant),
        user?.id ? resolveCurrentTenantRole(tenant, String(user.id), user.role) : null,
      ]);
      const body: ModuleAccessResponse = {
        modules,
        permissions: [...getPermissionsForRole(role ?? undefined, getUserRoleCatalog(user))],
      };
      reply.header("Cache-Control", "private, no-store");
      return reply.send(body);
    } catch (err) {
      logger.error({ err, tenant }, "Failed to load module availability");
      return reply
        .status(503)
        .send({ type: "service_unavailable", message: "Module access could not be verified" });
    }
  });
};

export default moduleAccessRoutes;
