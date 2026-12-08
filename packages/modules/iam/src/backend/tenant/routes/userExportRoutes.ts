import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { USERS_MODULE_MANIFEST } from "@mms/contracts";
import { registerModuleCsvExportRoutes } from "../lib/registerModuleCsvExportRoutes.js";
import { canDeleteCollection, canReadCollection, canWriteCollection } from "@mms/be-core/rbac";
import {
  moduleExportAuditBodySchema as userExportAuditSchema,
  usersCsvExportBodySchema,
  usersImportBodySchema,
} from "@mms/contracts";
import { registerModuleCsvImportRoutes } from "../lib/registerModuleCsvImportRoutes.js";
import { ARTIFACT_RATE_LIMIT } from "../lib/rateLimitConfig.js";
import { createStrictRateLimitGuard } from "../deps.js";

/** Users CSV export queue, import queue, and export audit logging. */
export const userExportRoutes: FastifyPluginAsync = async (fastify) => {
  // Both enqueue background artifact jobs; one request can start minutes of worker time.
  const artifactRateLimit = createStrictRateLimitGuard(fastify, ARTIFACT_RATE_LIMIT);
  const artifactPreHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    await artifactRateLimit(request, reply);
  };

  registerModuleCsvExportRoutes(fastify, {
    preHandler: artifactPreHandler,
    canRead: (user) => canReadCollection(user, "users"),
    canDeleteTrash: (user) => canDeleteCollection(user, "users"),
    bodySchema: usersCsvExportBodySchema,
    moduleId: USERS_MODULE_MANIFEST.moduleId,
    defaultLabel: "Exporting users…",
    entityNoun: "user",
    exportAuditAction: "user.export",
    queueAuditAction: "user.export.queue",
    exportAuditSchema: userExportAuditSchema,
    // The queue path writes the authoritative audit row; a second client-supplied
    // one would duplicate it and let the caller forge `count`/`scope` (C-09).
    registerExportAudit: false,
  });

  registerModuleCsvImportRoutes(fastify, {
    preHandler: artifactPreHandler,
    canWrite: (user) => canWriteCollection(user, "users"),
    bodySchema: usersImportBodySchema,
    moduleId: USERS_MODULE_MANIFEST.moduleId,
    defaultLabel: "Importing users…",
    entityNoun: "user",
    queueAuditAction: "user.import",
  });
};
