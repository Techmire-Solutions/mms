import type { FastifyPluginAsync } from "fastify";
import type { User } from "@mms/contracts";
import {
  HASANAT_MODULE_MANIFEST,
  hasanatCsvExportBodySchema,
  hasanatImportBodySchema,
  hasanatImportRowSchema,
} from "@mms/contracts";
import {
  registerModuleCsvExportRoutes,
  registerModuleCsvImportRoutes,
} from "@mms/be-core/http/routes";
import { canDeleteCollection, canReadCollection, canWriteCollection } from "@mms/be-core/rbac";

const COLLECTION = HASANAT_MODULE_MANIFEST.collectionKey;

/** Hasanat CSV export queue, import queue, and export audit logging. */
export const hasanatExportRoutes: FastifyPluginAsync = async (fastify) => {
  registerModuleCsvExportRoutes(fastify, {
    canRead: (user: User) => canReadCollection(user, COLLECTION),
    canDeleteTrash: (user: User) => canDeleteCollection(user, COLLECTION),
    bodySchema: hasanatCsvExportBodySchema,
    moduleId: HASANAT_MODULE_MANIFEST.moduleId,
    formats: ["csv", "json", "xlsx"],
    defaultLabel: "Exporting hasanat deeds…",
    entityNoun: "hasanat deed",
    exportAuditAction: "hasanat.export",
    queueAuditAction: "hasanat.export.queue",
  });

  registerModuleCsvImportRoutes(fastify, {
    canWrite: (user: User) => canWriteCollection(user, COLLECTION),
    bodySchema: hasanatImportBodySchema,
    preflight: { rowSchema: hasanatImportRowSchema },
    moduleId: HASANAT_MODULE_MANIFEST.moduleId,
    defaultLabel: "Importing hasanat deeds…",
    entityNoun: "hasanat deed",
    queueAuditAction: "hasanat.import",
  });
};
