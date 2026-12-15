import {
  configureAccountingExtraRoutes,
  configureAccountingFinancePort,
  configureAccountingJobEnqueuer,
  configureObligationVoucherPort,
} from "@mms/mod-accounting/backend/tenant";
import { financeUseCases } from "@mms/mod-billing/backend/use-cases";
import { obligationsRepository } from "@mms/mod-obligations/backend/repository";
import { listWakalaTypesByWorkspace } from "@mms/mod-obligations/backend/repository";
import { listObligationDistributionsByWorkspace } from "@mms/mod-obligations/backend/repository";
import { enqueueCsvExportJob } from "../../lib/csvExportEnqueue.js";
import { accountingExportRoutes, accountingReportRoutes } from "@mms/mod-accounting/backend/routes";
import {
  enqueueBackgroundJob,
  getUserBackgroundJob,
  QueueUnavailableError,
} from "../../services/backgroundJobWorkerService.js";
import { configureTransferJobRuntime } from "../../bootstrap/configureTransferJobRuntime.js";
import { configureUploadsRoot } from "@mms/be-core/storage";
import { configureTenantRoleMatrix } from "@mms/be-core/rbac";
import { getTenantRoleMatrix } from "../../services/rbacService.js";
import { resolveUploadsRoot } from "../../config/uploadConfig.js";

configureUploadsRoot(resolveUploadsRoot);
configureTenantRoleMatrix(getTenantRoleMatrix);

configureAccountingFinancePort({
  createInvoice: (input: Record<string, unknown>) => financeUseCases.createInvoice(input as never),
  createPayment: (input: Record<string, unknown>) => financeUseCases.createPayment(input as never),
});

configureObligationVoucherPort({
  findObligationCollectionById: (tenant, id) =>
    obligationsRepository.findObligationCollectionById(tenant, id),
  listWakalaTypesByWorkspace,
  listObligationDistributionsByWorkspace,
});

// Preserve the side-effect import's contract for script entrypoints that load
// this file directly; the normal app path configures it from the boot sequence.
configureTransferJobRuntime();

configureAccountingJobEnqueuer({
  getUserJob: (userId, jobId) => getUserBackgroundJob(userId, jobId),
  enqueueJob: (tenant, userId, job, payload) => enqueueBackgroundJob(tenant, userId, job, payload),
  enqueueCsvExport: (input) => enqueueCsvExportJob(input),
  isQueueUnavailable: (error) => error instanceof QueueUnavailableError,
});

configureAccountingExtraRoutes([accountingExportRoutes, accountingReportRoutes]);
