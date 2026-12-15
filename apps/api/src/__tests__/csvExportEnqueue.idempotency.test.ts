import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BackgroundJobRecord } from "@mms/contracts";
import {
  buildBackgroundJobId,
  buildDeterministicJobKey,
  buildPayloadDigest,
} from "@mms/be-core/jobs";

const mocks = vi.hoisted(() => ({
  enqueueBackgroundJob: vi.fn(),
  getUserBackgroundJob: vi.fn(),
  getUserBackgroundJobDigest: vi.fn(),
  retryFailedBackgroundJob: vi.fn(),
  retryTerminalBackgroundJob: vi.fn(),
  getExportArtifact: vi.fn(),
}));

vi.mock("../services/backgroundJobWorkerService.js", () => ({
  enqueueBackgroundJob: mocks.enqueueBackgroundJob,
  getUserBackgroundJob: mocks.getUserBackgroundJob,
  getUserBackgroundJobDigest: mocks.getUserBackgroundJobDigest,
  retryFailedBackgroundJob: mocks.retryFailedBackgroundJob,
  retryTerminalBackgroundJob: mocks.retryTerminalBackgroundJob,
}));

vi.mock("../services/exportArtifactService.js", () => ({
  getExportArtifact: mocks.getExportArtifact,
}));

import { enqueueCsvExportJob, type EnqueueCsvExportJobInput } from "../lib/csvExportEnqueue.js";
import { ConflictError } from "../lib/httpErrors.js";

const baseInput: EnqueueCsvExportJobInput = {
  tenant: "demo",
  userId: "u-1",
  moduleId: "students",
  label: "Exporting students",
  query: {},
  viewerRole: "admin",
  allowDeleted: false,
};

const operationPayload = {
  query: baseInput.query,
  columns: baseInput.columns,
  filename: baseInput.filename,
  format: "csv",
  allowDeleted: baseInput.allowDeleted,
  viewerRole: baseInput.viewerRole,
};
const digest = buildPayloadDigest(operationPayload);

function job(overrides: Partial<BackgroundJobRecord> = {}): BackgroundJobRecord {
  return {
    id: "job",
    moduleId: "students",
    kind: "export",
    status: "completed",
    label: "Exporting students",
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enqueueBackgroundJob.mockImplementation(
    (_tenant: string, _userId: string, next: BackgroundJobRecord) => Promise.resolve(next),
  );
  mocks.retryFailedBackgroundJob.mockImplementation(
    (_tenant: string, _userId: string, existing: BackgroundJobRecord) => Promise.resolve(existing),
  );
  mocks.retryTerminalBackgroundJob.mockImplementation(
    (_tenant: string, _userId: string, existing: BackgroundJobRecord) =>
      Promise.resolve({ ...existing, status: "pending", hasDownload: false }),
  );
  mocks.getExportArtifact.mockResolvedValue({ filename: "export.csv", content: "ok" });
});

describe("enqueueCsvExportJob idempotency", () => {
  it("returns a completed explicit-key job when the operation digest matches", async () => {
    const jobId = buildBackgroundJobId("demo", "u-1", "export-key-1");
    const existing = job({ id: jobId, hasDownload: true });
    mocks.getUserBackgroundJob.mockResolvedValue(existing);
    mocks.getUserBackgroundJobDigest.mockResolvedValue(digest);

    const result = await enqueueCsvExportJob({
      ...baseInput,
      idempotencyKey: "export-key-1",
    });

    expect(result).toBe(existing);
    expect(mocks.enqueueBackgroundJob).not.toHaveBeenCalled();
  });

  it("rejects an explicit key whose completed job has no verifiable digest", async () => {
    const jobId = buildBackgroundJobId("demo", "u-1", "export-key-2");
    mocks.getUserBackgroundJob.mockResolvedValue(job({ id: jobId }));
    mocks.getUserBackgroundJobDigest.mockResolvedValue(null);

    await expect(
      enqueueCsvExportJob({ ...baseInput, idempotencyKey: "export-key-2" }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(mocks.enqueueBackgroundJob).not.toHaveBeenCalled();
  });

  it("starts a fresh job when a no-key repeat finds a completed content-hash job", async () => {
    const deterministicKey = buildDeterministicJobKey({
      moduleId: "students",
      kind: "export",
      payload: operationPayload,
    });
    const deterministicJobId = buildBackgroundJobId("demo", "u-1", deterministicKey);
    mocks.getUserBackgroundJob.mockResolvedValue(job({ id: deterministicJobId }));

    const result = await enqueueCsvExportJob(baseInput);

    expect(result.id).not.toBe(deterministicJobId);
    expect(mocks.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo",
      "u-1",
      expect.objectContaining({ id: result.id }),
      expect.objectContaining({ query: baseInput.query }),
      digest,
    );
  });

  it("deduplicates a no-key repeat while the original export is still running", async () => {
    const deterministicKey = buildDeterministicJobKey({
      moduleId: "students",
      kind: "export",
      payload: operationPayload,
    });
    const deterministicJobId = buildBackgroundJobId("demo", "u-1", deterministicKey);
    const existing = job({ id: deterministicJobId, status: "running" });
    mocks.getUserBackgroundJob.mockResolvedValue(existing);

    const result = await enqueueCsvExportJob(baseInput);

    expect(result).toBe(existing);
    expect(mocks.enqueueBackgroundJob).not.toHaveBeenCalled();
  });

  it("rejects an explicit key with a different operation payload", async () => {
    const jobId = buildBackgroundJobId("demo", "u-1", "export-key-3");
    mocks.getUserBackgroundJob.mockResolvedValue(job({ id: jobId }));
    mocks.getUserBackgroundJobDigest.mockResolvedValue("not-the-same-digest");

    await expect(
      enqueueCsvExportJob({ ...baseInput, idempotencyKey: "export-key-3" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("retries a failed explicit-key job when the digest matches", async () => {
    const jobId = buildBackgroundJobId("demo", "u-1", "export-key-4");
    const existing = job({ id: jobId, status: "failed" });
    mocks.getUserBackgroundJob.mockResolvedValue(existing);
    mocks.getUserBackgroundJobDigest.mockResolvedValue(digest);

    await enqueueCsvExportJob({ ...baseInput, idempotencyKey: "export-key-4" });

    expect(mocks.retryFailedBackgroundJob).toHaveBeenCalledWith(
      "demo",
      "u-1",
      existing,
      expect.objectContaining({ query: baseInput.query, label: baseInput.label }),
    );
    expect(mocks.enqueueBackgroundJob).not.toHaveBeenCalled();
  });

  it("stores the requested language in the job payload without changing the digest", async () => {
    const result = await enqueueCsvExportJob({ ...baseInput, language: "ar" });

    expect(mocks.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo",
      "u-1",
      expect.objectContaining({ id: result.id }),
      expect.objectContaining({ language: "ar" }),
      digest,
    );
  });

  it("includes the chosen export format in the digest but not in the job language slot", async () => {
    const formatInput = { ...baseInput, format: "json" as const };
    const jsonDigest = buildPayloadDigest({ ...operationPayload, format: "json" });
    await enqueueCsvExportJob(formatInput);

    expect(mocks.enqueueBackgroundJob).toHaveBeenCalledWith(
      "demo",
      "u-1",
      expect.objectContaining({ id: expect.any(String) }),
      expect.objectContaining({ format: "json" }),
      jsonDigest,
    );
  });

  it("restarts a completed explicit-key export when its artifact is gone", async () => {
    const jobId = buildBackgroundJobId("demo", "u-1", "export-key-5");
    const existing = job({ id: jobId, hasDownload: true });
    mocks.getUserBackgroundJob.mockResolvedValue(existing);
    mocks.getUserBackgroundJobDigest.mockResolvedValue(digest);
    mocks.getExportArtifact.mockResolvedValueOnce(null);

    const result = await enqueueCsvExportJob({ ...baseInput, idempotencyKey: "export-key-5" });

    expect(result.status).toBe("pending");
    expect(mocks.retryTerminalBackgroundJob).toHaveBeenCalledWith(
      "demo",
      "u-1",
      existing,
      expect.objectContaining({ query: baseInput.query, label: baseInput.label }),
    );
    expect(mocks.enqueueBackgroundJob).not.toHaveBeenCalled();
  });

  it("restarts a completed explicit-key export when its download flag was cleared", async () => {
    const jobId = buildBackgroundJobId("demo", "u-1", "export-key-6");
    const existing = job({ id: jobId, hasDownload: false });
    mocks.getUserBackgroundJob.mockResolvedValue(existing);
    mocks.getUserBackgroundJobDigest.mockResolvedValue(digest);

    await enqueueCsvExportJob({ ...baseInput, idempotencyKey: "export-key-6" });

    expect(mocks.getExportArtifact).not.toHaveBeenCalled();
    expect(mocks.retryTerminalBackgroundJob).toHaveBeenCalledWith(
      "demo",
      "u-1",
      existing,
      expect.objectContaining({ query: baseInput.query }),
    );
  });

  it("restarts a cancelled explicit-key export", async () => {
    const jobId = buildBackgroundJobId("demo", "u-1", "export-key-7");
    const existing = job({ id: jobId, status: "cancelled", hasDownload: false });
    mocks.getUserBackgroundJob.mockResolvedValue(existing);
    mocks.getUserBackgroundJobDigest.mockResolvedValue(digest);

    await enqueueCsvExportJob({ ...baseInput, idempotencyKey: "export-key-7" });

    expect(mocks.retryTerminalBackgroundJob).toHaveBeenCalledWith(
      "demo",
      "u-1",
      existing,
      expect.objectContaining({ query: baseInput.query }),
    );
  });
});
