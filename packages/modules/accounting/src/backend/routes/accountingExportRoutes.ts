import type { FastifyPluginAsync } from "fastify";
import {
  ACCOUNTING_MODULE_MANIFEST,
  accountingCsvExportBodySchema,
  accountingImportBodySchema,
  moduleExportAuditBodySchema,
  type User,
  accountingImportRowSchema,
} from "@mms/contracts";
import { canDeleteCollection, canReadCollection, canWriteCollection } from "@mms/be-core/rbac";
import {
  registerModuleCsvExportRoutes,
  registerModuleCsvImportRoutes,
} from "@mms/be-core/http/routes";

const COLLECTION = ACCOUNTING_MODULE_MANIFEST.accountCollectionKey;

/** Accounting CSV export queue, import queue, and export audit logging. */
export const accountingExportRoutes: FastifyPluginAsync = async (fastify) => {
  await registerModuleCsvExportRoutes(fastify, {
    canRead: (user: User) => canReadCollection(user, COLLECTION),
    canDeleteTrash: (user: User) => canDeleteCollection(user, COLLECTION),
    bodySchema: accountingCsvExportBodySchema,
    moduleId: ACCOUNTING_MODULE_MANIFEST.moduleId,
    formats: ["csv", "json", "xlsx"],
    defaultLabel: "Exporting accounts…",
    entityNoun: "account",
    exportAuditAction: "accounting.export",
    queueAuditAction: "accounting.export.queue",
    exportAuditSchema: moduleExportAuditBodySchema,
  });

  await registerModuleCsvImportRoutes(fastify, {
    canWrite: (user: User) => canWriteCollection(user, COLLECTION),
    bodySchema: accountingImportBodySchema,
    preflight: { rowSchema: accountingImportRowSchema },
    moduleId: ACCOUNTING_MODULE_MANIFEST.moduleId,
    defaultLabel: "Importing accounts…",
    entityNoun: "account",
    queueAuditAction: "accounting.import",
  });
};
