/**
 * Faculty export routes.
 *
 * The queue path (`POST /export/csv`) writes the authoritative audit row, so the
 * legacy client-reportable `/export-audit` endpoint must not be registered: it
 * lets any reader forge export volume (contacts C-09 parity).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";

const mocks = vi.hoisted(() => ({
  enqueueBackgroundJob: vi.fn(),
  enqueueCsvExport: vi.fn(),
  getUserBackgroundJob: vi.fn(),
  recordModernAuditEvent: vi.fn(),
}));

vi.mock("../services/backgroundJobWorkerService.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/backgroundJobWorkerService.js")>()),
  enqueueBackgroundJob: mocks.enqueueBackgroundJob,
  getUserBackgroundJob: mocks.getUserBackgroundJob,
  registerBackgroundJobRunner: vi.fn(),
  hasBackgroundJobRunner: () => true,
  QueueUnavailableError: class QueueUnavailableError extends Error {},
}));

vi.mock("../lib/tenantContext.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/tenantContext.js")>()),
  getRequestTenant: () => "demo",
  getRequestAuditContext: () => ({}),
}));

vi.mock("@mms/be-core/jobs", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  enqueueBackgroundJob: mocks.enqueueBackgroundJob,
  getUserBackgroundJob: mocks.getUserBackgroundJob,
  registerBackgroundJobRunner: vi.fn(),
  // The route helpers refuse to enqueue for a module without a runner; these suites test the
  // queue/audit happy path, so the capability check is stubbed as "runner present".
  hasBackgroundJobRunner: () => true,
  QueueUnavailableError: class QueueUnavailableError extends Error {},
}));

vi.mock("@mms/be-core/audit", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  recordModernAuditEvent: mocks.recordModernAuditEvent,
  mapActionStringToAuditType: vi.fn(() => "EXPORT"),
}));

import { bindRequestTenant } from "@mms/be-core/http";
import { configureJobEnqueuer } from "@mms/be-core/jobs";
import { facultyExportRoutes } from "@mms/mod-faculty/backend/routes";

configureJobEnqueuer({
  getUserJob: vi.fn().mockResolvedValue(null),
  getUserJobPayload: vi.fn().mockResolvedValue(null),
  getUserJobDigest: vi.fn().mockResolvedValue(null),
  enqueueJob: vi.fn(),
  enqueueCsvExport: (input) => mocks.enqueueCsvExport(input) as never,
  retryFailedJob: vi.fn(),
  hasRunner: () => true,
  isQueueUnavailable: () => false,
  isJobLimitError: () => false,
});

const ADMIN = { id: 7, role: "admin", email: "admin@test.com" };

function buildApp() {
  const fastify = Fastify();
  fastify.addHook("onRequest", async (request) => {
    (request as unknown as { user: unknown }).user = ADMIN;
    bindRequestTenant("demo");
  });
  void fastify.register(facultyExportRoutes, { prefix: "/api/faculty" });
  return fastify;
}

describe("faculty export routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUserBackgroundJob.mockResolvedValue(null);
    mocks.recordModernAuditEvent.mockResolvedValue(undefined);
    mocks.enqueueBackgroundJob.mockImplementation((_t: string, _u: string, job) =>
      Promise.resolve(job),
    );
    mocks.enqueueCsvExport.mockResolvedValue({
      id: "job-export",
      moduleId: "faculty",
      kind: "export",
      status: "completed",
      label: "Exported faculty",
      createdAt: new Date().toISOString(),
    });
  });

  it("no longer serves the client-forgeable `/export-audit` endpoint", async () => {
    const fastify = buildApp();

    const res = await fastify.inject({
      method: "POST",
      url: "/api/faculty/export-audit",
      payload: { count: 999, scope: "all" },
    });

    expect(res.statusCode).toBe(404);
    expect(mocks.recordModernAuditEvent).not.toHaveBeenCalled();
  });

  it("keeps the authoritative queue-time export audit row", async () => {
    const fastify = buildApp();

    const res = await fastify.inject({
      method: "POST",
      url: "/api/faculty/export/csv",
      payload: { query: {} },
    });

    expect(res.statusCode).toBe(202);
    expect(mocks.recordModernAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        tableName: "faculty",
        newState: expect.objectContaining({ action: "faculty.export.queue" }),
      }),
    );
  });
});
