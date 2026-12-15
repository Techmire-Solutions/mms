import type { FastifyPluginAsync } from "fastify";
import { USERS_MODULE_MANIFEST } from "@mms/contracts";
import { registerModuleCsvExportRoutes } from "../lib/registerModuleCsvExportRoutes.js";
import { canDeleteCollection, canReadCollection, canWriteCollection } from "@mms/be-core/rbac";
import {
  moduleExportAuditBodySchema as userExportAuditSchema,
  usersCsvExportBodySchema,
  usersImportBodySchema,
  userImportRowSchema,
} from "@mms/contracts";
import { registerModuleCsvImportRoutes } from "../lib/registerModuleCsvImportRoutes.js";

/** Users CSV export queue, import queue, and export audit logging. */
export const userExportRoutes: FastifyPluginAsync = async (fastify) => {
  registerModuleCsvExportRoutes(fastify, {
    canRead: (user) => canReadCollection(user, "users"),
    canDeleteTrash: (user) => canDeleteCollection(user, "users"),
    bodySchema: usersCsvExportBodySchema,
    moduleId: USERS_MODULE_MANIFEST.moduleId,
    formats: ["csv", "json", "xlsx"],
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
    canWrite: (user) => canWriteCollection(user, "users"),
    bodySchema: usersImportBodySchema,
    preflight: { rowSchema: userImportRowSchema },
    moduleId: USERS_MODULE_MANIFEST.moduleId,
    defaultLabel: "Importing users…",
    entityNoun: "user",
    queueAuditAction: "user.import",
  });
};
