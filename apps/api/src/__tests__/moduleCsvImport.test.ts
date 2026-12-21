import { describe, it, expect, vi, beforeEach } from "vitest";
import Fastify from "fastify";
import { z } from "zod";
import { registerModuleCsvImportRoutes } from "../lib/registerModuleCsvImportRoutes.js";
import { registerModuleCsvImportJobRunner } from "../lib/registerModuleCsvImportJobRunner.js";
import * as workerService from "../services/backgroundJobWorkerService.js";
import {
  buildBackgroundJobId,
  buildDeterministicJobKey,
  buildPayloadDigest,
  configureJobEnqueuer,
} from "@mms/be-core/jobs";
import { bindRequestTenant } from "@mms/be-core/http";
import { createModuleTransferSchema, registerModuleTransferSchema } from "@mms/contracts";

vi.mock("../services/backgroundJobWorkerService.js", () => ({
  enqueueBackgroundJob: vi.fn(),
  getUserBackgroundJob: vi.fn(),
  getUserBackgroundJobDigest: vi.fn().mockResolvedValue(null),
  getUserBackgroundJobPayload: vi.fn(),
  registerBackgroundJobRunner: vi.fn(),
  // The route helpers refuse to enqueue for a module without a runner; these suites test the
  // queue/audit happy path, so the capability check is stubbed as "runner present".
  hasBackgroundJobRunner: () => true,
  QueueUnavailableError: class QueueUnavailableError extends Error {},
}));

vi.mock("../../../../packages/be-core/dist/jobs/jobRunnerRegistry.js", () => ({
  registerBackgroundJobRunner: (
    ...args: Parameters<typeof workerService.registerBackgroundJobRunner>
  ) => workerService.registerBackgroundJobRunner(...args),
  hasBackgroundJobRunner: () => true,
}));
vi.mock("@mms/be-core/jobs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/be-core/jobs")>()),
  enqueueBackgroundJob: (...args: Parameters<typeof workerService.enqueueBackgroundJob>) =>
    workerService.enqueueBackgroundJob(...args),
  getUserBackgroundJob: (...args: Parameters<typeof workerService.getUserBackgroundJob>) =>
    workerService.getUserBackgroundJob(...args),
  registerBackgroundJobRunner: (
    ...args: Parameters<typeof workerService.registerBackgroundJobRunner>
  ) => workerService.registerBackgroundJobRunner(...args),
  hasBackgroundJobRunner: () => true,
}));

vi.mock("../lib/tenantContext.js", () => ({
  getRequestTenant: vi.fn(),
  getRequestAuditContext: () => null,
}));

vi.mock("@mms/be-core/audit", () => ({
  recordModernAuditEvent: vi.fn().mockResolvedValue(undefined),
  mapActionStringToAuditType: vi.fn().mockReturnValue("IMPORT"),
}));

configureJobEnqueuer({
  getUserJob: (userId, jobId, tenantId) =>
    workerService.getUserBackgroundJob(userId, jobId, tenantId),
  getUserJobPayload: (userId, jobId, tenantId) =>
    workerService.getUserBackgroundJobPayload(userId, jobId, tenantId),
  getUserJobDigest: (userId, jobId, tenantId) =>
    workerService.getUserBackgroundJobDigest(userId, jobId, tenantId),
  enqueueJob: (tenant, userId, job, payload, payloadDigest) =>
    workerService.enqueueBackgroundJob(tenant, userId, job, payload, payloadDigest),
  enqueueCsvExport: vi.fn(),
  retryFailedJob: vi.fn(),
  hasRunner: () => true,
  isQueueUnavailable: () => false,
  isJobLimitError: () => false,
});

const fileImportTestSchema = createModuleTransferSchema<{
  name?: string;
  description?: string;
}>({
  moduleId: "file-import-test",
  entityNounPlural: "rows",
  defaultFilename: "file-import-test.csv",
  duplicateKey: (row) => row.name?.trim().toLowerCase() || null,
  fields: [
    { key: "name", label: "Name", required: true, sample: "Ali" },
    { key: "description", label: "Description", sample: "note" },
  ],
});
registerModuleTransferSchema(fileImportTestSchema);

const fileImportTestBodySchema = z
  .object({
    rows: z.array(
      z.object({
        name: z.string().min(1),
        description: z.string().optional(),
      }),
    ),
    label: z.string().optional(),
    idempotencyKey: z.string().optional(),
    sourceRowOffset: z.number().optional(),
    rowNumbers: z.array(z.number().int().min(1)).optional(),
    duplicatePolicy: z.enum(["allow", "skip", "reject"]).optional(),
  })
  .strict();

const fileImportTestOptions = {
  canWrite: () => true,
  bodySchema: fileImportTestBodySchema,
  moduleId: "file-import-test",
  defaultLabel: "Importing test rows",
  entityNoun: "row",
  queueAuditAction: "file-import-test.import",
};

function buildFileImportApp() {
  const fastify = Fastify();
  fastify.addHook("onRequest", async (req) => {
    req.user = { id: 42, role: "admin", email: "admin@test.com" } as any;
    bindRequestTenant("demo-tenant");
  });
  registerModuleCsvImportRoutes(fastify, fileImportTestOptions);
  return fastify;
}

function multipartUpload(
  file: { filename: string; content: string; contentType: string },
  fields: Record<string, string> = {},
) {
  const boundary = "----mms-file-import-test";
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n${file.content}\r\n--${boundary}--\r\n`,
    ),
  );
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    payload: Buffer.concat(parts),
  };
}

describe("registerModuleCsvImportRoutes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects forbidden users", async () => {
    const fastify = Fastify();
    fastify.addHook("onRequest", async (req) => {
      req.user = { id: 1, role: "viewer", email: "v@test.com" } as any;
    });

    registerModuleCsvImportRoutes(fastify, {
      canWrite: () => false,
      bodySchema: z.object({ rows: z.array(z.any()) }),
      moduleId: "test-mod",
      defaultLabel: "Importing test",
      entityNoun: "item",
      queueAuditAction: "test.import",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: { rows: [{ a: 1 }] },
    });

    expect(res.statusCode).toBe(403);
  });

  it("enqueues job and records audit on valid request", async () => {
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(null);
    vi.mocked(workerService.enqueueBackgroundJob).mockResolvedValue({
      id: "job-123",
      moduleId: "test-mod",
      kind: "import",
      status: "running",
      label: "Importing test",
      createdAt: new Date().toISOString(),
    });

    const fastify = Fastify();
    fastify.addHook("onRequest", async (req) => {
      req.user = { id: 42, role: "admin", email: "admin@test.com" } as any;
      bindRequestTenant("demo-tenant");
    });

    registerModuleCsvImportRoutes(fastify, {
      canWrite: () => true,
      bodySchema: z.object({ rows: z.array(z.any()) }),
      moduleId: "test-mod",
      defaultLabel: "Importing test",
      entityNoun: "item",
      queueAuditAction: "test.import",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: { rows: [{ id: 1 }, { id: 2 }] },
    });

    expect(res.statusCode).toBe(202);
    expect(workerService.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo-tenant",
      "42",
      expect.objectContaining({ moduleId: "test-mod", kind: "import" }),
      expect.objectContaining({ rows: [{ id: 1 }, { id: 2 }] }),
      expect.any(String),
    );
  });

  it("returns an existing completed job when the explicit key and digest match", async () => {
    const rows = [{ id: 1 }];
    const digest = buildPayloadDigest({ rows, sourceRowOffset: 0 });
    const jobId = buildBackgroundJobId("demo-tenant", "42", "import-key-1");
    const existing = {
      id: jobId,
      moduleId: "test-mod",
      kind: "import",
      status: "completed",
      label: "Importing test",
      createdAt: new Date().toISOString(),
    };
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(existing as never);
    vi.mocked(workerService.getUserBackgroundJobDigest).mockResolvedValue(digest);

    const fastify = Fastify();
    fastify.addHook("onRequest", async (req) => {
      req.user = { id: 42, role: "admin", email: "admin@test.com" } as any;
      bindRequestTenant("demo-tenant");
    });
    registerModuleCsvImportRoutes(fastify, {
      canWrite: () => true,
      bodySchema: z.object({
        rows: z.array(z.any()),
        idempotencyKey: z.string().optional(),
        sourceRowOffset: z.number().optional(),
      }),
      moduleId: "test-mod",
      defaultLabel: "Importing test",
      entityNoun: "item",
      queueAuditAction: "test.import",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: { rows, idempotencyKey: "import-key-1" },
    });

    expect(res.statusCode).toBe(202);
    expect(res.json().job.id).toBe(jobId);
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
  });

  it("rejects an explicit retry when the existing job has a different digest", async () => {
    const rows = [{ id: 1 }];
    const jobId = buildBackgroundJobId("demo-tenant", "42", "import-key-2");
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue({
      id: jobId,
      moduleId: "test-mod",
      kind: "import",
      status: "completed",
      label: "Importing test",
      createdAt: new Date().toISOString(),
    } as never);
    vi.mocked(workerService.getUserBackgroundJobDigest).mockResolvedValue("different");

    const fastify = Fastify();
    fastify.addHook("onRequest", async (req) => {
      req.user = { id: 42, role: "admin", email: "admin@test.com" } as any;
      bindRequestTenant("demo-tenant");
    });
    registerModuleCsvImportRoutes(fastify, {
      canWrite: () => true,
      bodySchema: z.object({
        rows: z.array(z.any()),
        idempotencyKey: z.string().optional(),
        sourceRowOffset: z.number().optional(),
      }),
      moduleId: "test-mod",
      defaultLabel: "Importing test",
      entityNoun: "item",
      queueAuditAction: "test.import",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: { rows, idempotencyKey: "import-key-2" },
    });

    expect(res.statusCode).toBe(409);
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
  });

  it("does not reuse a completed content-hash job when no key was supplied", async () => {
    const rows = [{ id: 1 }];
    const deterministicKey = buildDeterministicJobKey({
      moduleId: "test-mod",
      kind: "import",
      payload: { rows, sourceRowOffset: 0 },
    });
    const deterministicJobId = buildBackgroundJobId("demo-tenant", "42", deterministicKey);
    const existing = {
      id: deterministicJobId,
      moduleId: "test-mod",
      kind: "import",
      status: "completed",
      label: "Importing test",
      createdAt: new Date().toISOString(),
    };
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(existing as never);

    const fastify = Fastify();
    fastify.addHook("onRequest", async (req) => {
      req.user = { id: 42, role: "admin", email: "admin@test.com" } as any;
      bindRequestTenant("demo-tenant");
    });
    registerModuleCsvImportRoutes(fastify, {
      canWrite: () => true,
      bodySchema: z.object({ rows: z.array(z.any()) }),
      moduleId: "test-mod",
      defaultLabel: "Importing test",
      entityNoun: "item",
      queueAuditAction: "test.import",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: { rows },
    });

    expect(res.statusCode).toBe(202);
    expect(workerService.enqueueBackgroundJob).toHaveBeenCalled();
    const enqueuedJob = vi.mocked(workerService.enqueueBackgroundJob).mock.calls[0]?.[2];
    expect(enqueuedJob?.id).not.toBe(deterministicJobId);
  });

  it("still deduplicates a no-key repeat while the original job is active", async () => {
    const rows = [{ id: 1 }];
    const deterministicKey = buildDeterministicJobKey({
      moduleId: "test-mod",
      kind: "import",
      payload: { rows, sourceRowOffset: 0 },
    });
    const deterministicJobId = buildBackgroundJobId("demo-tenant", "42", deterministicKey);
    const existing = {
      id: deterministicJobId,
      moduleId: "test-mod",
      kind: "import",
      status: "running",
      label: "Importing test",
      createdAt: new Date().toISOString(),
    };
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(existing as never);

    const fastify = Fastify();
    fastify.addHook("onRequest", async (req) => {
      req.user = { id: 42, role: "admin", email: "admin@test.com" } as any;
      bindRequestTenant("demo-tenant");
    });
    registerModuleCsvImportRoutes(fastify, {
      canWrite: () => true,
      bodySchema: z.object({ rows: z.array(z.any()) }),
      moduleId: "test-mod",
      defaultLabel: "Importing test",
      entityNoun: "item",
      queueAuditAction: "test.import",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: { rows },
    });

    expect(res.statusCode).toBe(202);
    expect(res.json().job.id).toBe(deterministicJobId);
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
  });
});

describe("registerModuleCsvImportRoutes preflight", () => {
  it("returns per-row schema errors with the source-file row offset and enqueues nothing", async () => {
    const rowSchema = z.object({ name: z.string().min(1) });
    const fastify = Fastify();
    fastify.addHook("onRequest", async (req) => {
      req.user = { id: 42, role: "admin", email: "admin@test.com" } as any;
      bindRequestTenant("demo-tenant");
    });
    registerModuleCsvImportRoutes(fastify, {
      canWrite: () => true,
      bodySchema: z.object({ rows: z.array(rowSchema) }),
      preflight: { rowSchema },
      moduleId: "test-mod",
      defaultLabel: "Importing test",
      entityNoun: "item",
      queueAuditAction: "test.import",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import/preflight",
      payload: { rows: [{ name: "" }, { name: "Ali" }], sourceRowOffset: 1 },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      total: 2,
      valid: 1,
      invalid: 1,
      errors: [{ row: 2, reason: expect.stringContaining("name") }],
    });
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
  });
});

describe("registerModuleCsvImportJobRunner", () => {
  it("registers runner and tracks progress", async () => {
    let registeredRunner: any;
    vi.mocked(workerService.registerBackgroundJobRunner).mockImplementation((_key, runner) => {
      registeredRunner = runner;
    });

    const mockImportBatch = vi.fn().mockResolvedValue({ imported: 5, total: 5 });

    registerModuleCsvImportJobRunner({
      moduleId: "test-mod",
      entityNounPlural: "items",
      importBatch: mockImportBatch,
    });

    expect(workerService.registerBackgroundJobRunner).toHaveBeenCalledWith(
      "test-mod:import",
      expect.any(Function),
    );

    const mockCtx = {
      tenant: "demo-tenant",
      userId: "42",
      jobId: "job-123",
      updateProgress: vi.fn().mockResolvedValue(undefined),
      complete: vi.fn().mockResolvedValue(undefined),
    };

    await registeredRunner({ rows: [1, 2, 3, 4, 5], viewerRole: "admin" }, mockCtx);

    expect(mockCtx.updateProgress).toHaveBeenCalledWith(0, 5);
    expect(mockImportBatch).toHaveBeenCalled();
    expect(mockCtx.complete).toHaveBeenCalledWith({
      label: "Imported 5 of 5 items",
      progress: { current: 5, total: 5 },
    });
  });
});

describe("registerModuleCsvImportRoutes file ingestion", () => {
  const csvHeaders = {
    "content-type": "multipart/form-data",
  };

  it("uploads a CSV, maps it server-side, and enqueues source row numbers", async () => {
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(null);
    vi.mocked(workerService.enqueueBackgroundJob).mockResolvedValue({
      id: "job-file-1",
      moduleId: "file-import-test",
      kind: "import",
      status: "running",
      label: "Importing test rows",
      createdAt: new Date().toISOString(),
    });
    const fastify = buildFileImportApp();
    const upload = multipartUpload({
      filename: "rows.csv",
      contentType: "text/csv",
      content: "Name,Description\nAli,First row\n",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import/file",
      headers: { ...csvHeaders, "content-type": upload.contentType },
      payload: upload.payload,
    });

    expect(res.statusCode, res.body).toBe(202);
    expect(res.json().job.id).toBe("job-file-1");
    expect(workerService.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo-tenant",
      "42",
      expect.objectContaining({ moduleId: "file-import-test", kind: "import" }),
      expect.objectContaining({
        rows: [{ name: "Ali", description: "First row" }],
        rowNumbers: [2],
        sourceRowOffset: 0,
        language: "en",
      }),
      expect.any(String),
    );
    await fastify.close();
  });

  it("queues valid rows and returns mapping row diagnostics", async () => {
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(null);
    vi.mocked(workerService.enqueueBackgroundJob).mockResolvedValue({
      id: "job-file-2",
      moduleId: "file-import-test",
      kind: "import",
      status: "running",
      label: "Importing test rows",
      createdAt: new Date().toISOString(),
    });
    const fastify = buildFileImportApp();
    const upload = multipartUpload({
      filename: "rows.csv",
      contentType: "text/csv",
      content: "Name,Description\nAli,First row\n,Missing name\n",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import/file",
      headers: { ...csvHeaders, "content-type": upload.contentType },
      payload: upload.payload,
    });

    expect(res.statusCode, res.body).toBe(202);
    expect(res.json().diagnostics).toEqual({
      rowErrors: [{ row: 3, error: "Missing required field: Name" }],
    });
    expect(workerService.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo-tenant",
      "42",
      expect.anything(),
      expect.objectContaining({
        rows: [{ name: "Ali", description: "First row" }],
        rowNumbers: [2],
      }),
      expect.any(String),
    );
    await fastify.close();
  });

  it("rejects a file with missing required headers and enqueues nothing", async () => {
    const fastify = buildFileImportApp();
    const upload = multipartUpload({
      filename: "rows.csv",
      contentType: "text/csv",
      content: "Description,Status\nMissing name,active\n",
    });

    const res = await fastify.inject({
      method: "POST",
      url: "/import/file",
      headers: { ...csvHeaders, "content-type": upload.contentType },
      payload: upload.payload,
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().details.missingHeaders).toContain("Name");
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
    await fastify.close();
  });

  it("rejects an unsupported upload type and a missing file", async () => {
    const fastify = buildFileImportApp();
    const unsupported = multipartUpload({
      filename: "rows.xls",
      contentType: "application/vnd.ms-excel",
      content: "Name\nAli\n",
    });
    const badType = await fastify.inject({
      method: "POST",
      url: "/import/file",
      headers: { ...csvHeaders, "content-type": unsupported.contentType },
      payload: unsupported.payload,
    });
    expect(badType.statusCode).toBe(400);

    const boundary = "----mms-missing-file";
    const missing = await fastify.inject({
      method: "POST",
      url: "/import/file",
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.from(`--${boundary}--\r\n`),
    });
    expect(missing.statusCode).toBe(400);
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
    await fastify.close();
  });
});

describe("registerModuleCsvImportRoutes duplicate policy", () => {
  it("skips later duplicates and queues source-row diagnostics", async () => {
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(null);
    vi.mocked(workerService.enqueueBackgroundJob).mockResolvedValue({
      id: "job-dup-1",
      moduleId: "file-import-test",
      kind: "import",
      status: "running",
      label: "Importing test rows",
      createdAt: new Date().toISOString(),
    });
    const fastify = buildFileImportApp();

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: {
        rows: [
          { name: "Ali", description: "first" },
          { name: "ali", description: "second" },
        ],
        sourceRowOffset: 1,
        rowNumbers: [2, 3],
        duplicatePolicy: "skip",
      },
    });

    expect(res.statusCode, res.body).toBe(202);
    expect(res.json().diagnostics).toEqual({
      duplicateRows: [{ row: 3, firstRow: 2, reason: "Duplicate row (matches row 2)" }],
    });
    expect(workerService.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo-tenant",
      "42",
      expect.objectContaining({ moduleId: "file-import-test", kind: "import" }),
      expect.objectContaining({
        rows: [{ name: "Ali", description: "first" }],
        rowNumbers: [2],
        // Skipped in-file duplicates count as duplicates, not failures.
        preErrors: [{ row: 3, reason: "Duplicate row (matches row 2)", kind: "duplicate" }],
        originalTotal: 2,
      }),
      expect.any(String),
    );
    await fastify.close();
  });

  it("rejects the whole request when the duplicate policy is reject", async () => {
    const fastify = buildFileImportApp();

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: {
        rows: [
          { name: "Ali", description: "first" },
          { name: "ali", description: "second" },
        ],
        duplicatePolicy: "reject",
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().message).toMatch(/Duplicate rows/i);
    expect(res.json().details.duplicateRows).toHaveLength(1);
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
    await fastify.close();
  });

  it("passes through exact source row numbers for allow-policy imports", async () => {
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(null);
    vi.mocked(workerService.enqueueBackgroundJob).mockResolvedValue({
      id: "job-dup-2",
      moduleId: "file-import-test",
      kind: "import",
      status: "running",
      label: "Importing test rows",
      createdAt: new Date().toISOString(),
    });
    const fastify = buildFileImportApp();

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: {
        rows: [
          { name: "Ali", description: "first" },
          { name: "Ali", description: "second" },
        ],
        rowNumbers: [2, 5],
        duplicatePolicy: "allow",
      },
    });

    expect(res.statusCode, res.body).toBe(202);
    expect(workerService.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo-tenant",
      "42",
      expect.anything(),
      expect.objectContaining({
        rows: [
          { name: "Ali", description: "first" },
          { name: "Ali", description: "second" },
        ],
        rowNumbers: [2, 5],
      }),
      expect.any(String),
    );
    const payload = vi.mocked(workerService.enqueueBackgroundJob).mock.calls[0]?.[3] as Record<
      string,
      unknown
    >;
    expect(payload.preErrors).toBeUndefined();
    expect(payload.originalTotal).toBeUndefined();
    await fastify.close();
  });

  it("rejects a body whose rowNumbers do not align with its rows", async () => {
    const fastify = buildFileImportApp();

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: { rows: [{ name: "Ali" }], rowNumbers: [2, 3] },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().message).toMatch(/rowNumbers must align/i);
    await fastify.close();
  });

  it("applies the duplicate policy to multipart file uploads", async () => {
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(null);
    vi.mocked(workerService.enqueueBackgroundJob).mockResolvedValue({
      id: "job-dup-file-1",
      moduleId: "file-import-test",
      kind: "import",
      status: "running",
      label: "Importing test rows",
      createdAt: new Date().toISOString(),
    });
    const fastify = buildFileImportApp();
    const upload = multipartUpload(
      {
        filename: "rows.csv",
        contentType: "text/csv",
        content: "Name,Description\nAli,First\nAli,Second\n",
      },
      { duplicatePolicy: "skip" },
    );

    const res = await fastify.inject({
      method: "POST",
      url: "/import/file",
      headers: { "content-type": upload.contentType },
      payload: upload.payload,
    });

    expect(res.statusCode, res.body).toBe(202);
    expect(res.json().diagnostics).toEqual({
      duplicateRows: [{ row: 3, firstRow: 2, reason: "Duplicate row (matches row 2)" }],
    });
    expect(workerService.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo-tenant",
      "42",
      expect.objectContaining({ moduleId: "file-import-test", kind: "import" }),
      expect.objectContaining({
        rows: [{ name: "Ali", description: "First" }],
        rowNumbers: [2],
        // Skipped in-file duplicates count as duplicates, not failures.
        preErrors: [{ row: 3, reason: "Duplicate row (matches row 2)", kind: "duplicate" }],
        originalTotal: 2,
      }),
      expect.any(String),
    );
    await fastify.close();
  });

  it("rejects duplicate rows on multipart upload when the policy is reject", async () => {
    const fastify = buildFileImportApp();
    const upload = multipartUpload(
      {
        filename: "rows.csv",
        contentType: "text/csv",
        content: "Name,Description\nAli,First\nAli,Second\n",
      },
      { duplicatePolicy: "reject" },
    );

    const res = await fastify.inject({
      method: "POST",
      url: "/import/file",
      headers: { "content-type": upload.contentType },
      payload: upload.payload,
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().details.duplicateRows).toHaveLength(1);
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
    await fastify.close();
  });

  it("keeps the legacy digest stable when the client adds exact rowNumbers", async () => {
    const rows = [{ name: "Ali", description: "first" }];
    const digest = buildPayloadDigest({ rows, sourceRowOffset: 1 });
    const jobId = buildBackgroundJobId("demo-tenant", "42", "import-policy-key-1");
    const existing = {
      id: jobId,
      moduleId: "file-import-test",
      kind: "import",
      status: "completed",
      label: "Importing test rows",
      createdAt: new Date().toISOString(),
    };
    vi.mocked(workerService.getUserBackgroundJob).mockResolvedValue(existing as never);
    vi.mocked(workerService.getUserBackgroundJobDigest).mockResolvedValue(digest);
    const fastify = buildFileImportApp();

    const res = await fastify.inject({
      method: "POST",
      url: "/import",
      payload: {
        rows,
        sourceRowOffset: 1,
        rowNumbers: [2],
        duplicatePolicy: "allow",
        idempotencyKey: "import-policy-key-1",
      },
    });

    expect(res.statusCode, res.body).toBe(202);
    expect(res.json().job.id).toBe(jobId);
    expect(workerService.enqueueBackgroundJob).not.toHaveBeenCalled();
    await fastify.close();
  });
});
