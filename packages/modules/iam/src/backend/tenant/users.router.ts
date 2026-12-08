import type { FastifyInstance, FastifyPluginOptions } from "fastify";
import { USERS_MODULE_MANIFEST, type User } from "@mms/contracts";
import { registerCountRoute, registerMetricsRoute } from "@mms/be-core/http/crud";
import { canReadCollection } from "@mms/be-core/rbac";
import { sendDatabaseError, sendForbidden } from "@mms/be-core/http/errors";

import { usersUseCases } from "./use-cases/usersUseCases.js";
import { userExportRoutes } from "./routes/userExportRoutes.js";
import { userSetupConfigRoutes } from "./routes/userSetupConfigRoutes.js";
import { userContractRouter } from "./routes/userContractRouter.js";

const USERS_COLLECTION = USERS_MODULE_MANIFEST.collectionKey;
const LOGS_COLLECTION = "user_activity_logs";

/**
 * Users module routes — workspace users CRUD, soft-delete, activity logs, column preferences.
 */
export default async function usersRoutes(
  fastify: FastifyInstance,
  _options: FastifyPluginOptions,
): Promise<void> {
  await fastify.register(
    async (sub) => {
      await sub.register(userSetupConfigRoutes);
      await sub.register(userExportRoutes);

      registerMetricsRoute(sub, {
        collection: USERS_COLLECTION,
        errorMessagePrefix: "workspace users",
        loadMetricsFn: usersUseCases.loadUsersCommandMetrics,
      });

      registerCountRoute(sub, {
        path: "/count",
        collection: USERS_COLLECTION,
        loadCountFn: usersUseCases.countUsers,
        errorMessagePrefix: "workspace users",
      });

      // Read-only activity feed. The old `PUT /activity/bulk` accepted
      // client-authored `action`/`detail`/`module` rows and wrote no audit event,
      // so it could forge the very trail it displayed — the server is the only
      // writer of activity rows now.
      sub.get("/activity", async (request, reply) => {
        const user = request.user as User;
        if (!canReadCollection(user, LOGS_COLLECTION)) return sendForbidden(reply);
        try {
          return reply.send({ logs: await usersUseCases.loadLogs() });
        } catch (error: unknown) {
          return sendDatabaseError(reply, "Failed to load activity logs", error);
        }
      });
    },
    { prefix: "/api/users" },
  );

  await fastify.register(userContractRouter);
}
