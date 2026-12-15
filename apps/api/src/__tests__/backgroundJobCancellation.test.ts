import { beforeEach, describe, expect, it, vi } from "vitest";

const { txMock, patches, isCancellationMock, markCancellationMock, publishMock } = vi.hoisted(
  () => {
    const patches: Array<Record<string, unknown>> = [];
    const baseRow = {
      id: "job-1",
      moduleId: "contacts",
      kind: "export",
      status: "running",
      label: "Export",
      hasDownload: false,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      completedAt: null,
    };
    const tx = {
      update: () => ({
        set: (values: Record<string, unknown>) => {
          patches.push(values);
          return {
            where: () => ({
              returning: async () =>
                values.status === "completed" ? [] : [{ ...baseRow, ...values }],
            }),
          };
        },
      }),
    };
    return {
      txMock: tx,
      patches,
      isCancellationMock: vi.fn(),
      markCancellationMock: vi.fn(),
      publishMock: vi.fn().mockResolvedValue(undefined),
    };
  },
);

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),
  withTenant: async (_tenant: string, callback: (tx: unknown) => Promise<unknown>) =>
    callback(txMock),
}));
vi.mock("../lib/tenantContext.js", () => ({
  runWithTenant: (_tenant: string, callback: () => Promise<unknown>) => callback(),
  bindRequestUserId: () => undefined,
  bindRequestAuditContext: () => undefined,
}));
vi.mock("../lib/backgroundJobModuleAccess.js", () => ({
  resolveBackgroundJobAccessContext: vi.fn().mockResolvedValue({
    denial: null,
    viewerRole: null,
    allowDeleted: undefined,
  }),
}));
vi.mock("../worker/pubsub/jobPubSub.js", () => ({
  publishJobEvent: publishMock,
}));
vi.mock("../services/backgroundJobService.js", () => ({
  rowToJobRecord: (row: { id: string; status: string }) => row,
  createDatabaseBackgroundJob: vi.fn(),
  getUserBackgroundJob: vi.fn(),
  getUserBackgroundJobPayload: vi.fn(),
}));
vi.mock("../services/backgroundJobCancellationService.js", () => ({
  isBackgroundJobCancellationRequested: isCancellationMock,
  markBackgroundJobCancelled: markCancellationMock,
}));

import { executeJob, registerBackgroundJobRunner } from "../services/backgroundJobWorkerService.js";

const cancelledJob = {
  id: "job-1",
  moduleId: "contacts",
  kind: "export",
  status: "cancelled",
  label: "Export",
  completedAt: "2026-01-01T00:00:03.000Z",
};

describe("executeJob cancellation", () => {
  beforeEach(() => {
    patches.length = 0;
    isCancellationMock.mockReset();
    markCancellationMock.mockReset().mockResolvedValue(cancelledJob);
    publishMock.mockClear();
  });

  it("never starts a runner when cancellation was requested while queued", async () => {
    isCancellationMock.mockResolvedValue(true);
    let ran = false;
    registerBackgroundJobRunner("contacts:export", async () => {
      ran = true;
    });

    await executeJob("demo", "u-1", "job-1", "contacts", "export", {});
    expect(ran).toBe(false);
    expect(markCancellationMock).toHaveBeenCalledWith("demo", "job-1");
    expect(publishMock).toHaveBeenCalledWith(
      expect.objectContaining({ event: "job-cancelled", jobId: "job-1" }),
    );
  });

  it("aborts a running job on the next poll and resolves as cancelled without retrying", async () => {
    let calls = 0;
    isCancellationMock.mockImplementation(async () => {
      calls += 1;
      return calls >= 2;
    });
    let aborted = false;
    registerBackgroundJobRunner("contacts:mid-flight", async (_payload, ctx) => {
      await new Promise<void>((resolve) => {
        ctx.signal?.addEventListener(
          "abort",
          () => {
            aborted = true;
            resolve();
          },
          { once: true },
        );
      });
    });

    await executeJob("demo", "u-1", "job-1", "contacts", "mid-flight", {});
    expect(aborted).toBe(true);
    expect(markCancellationMock).toHaveBeenCalledWith("demo", "job-1");
    expect(publishMock).toHaveBeenCalledWith(
      expect.objectContaining({ event: "job-cancelled", jobId: "job-1" }),
    );
    expect(publishMock).not.toHaveBeenCalledWith(expect.objectContaining({ event: "job-failed" }));
  }, 5_000);

  it("does not let a completing runner overwrite a pending cancellation", async () => {
    let calls = 0;
    isCancellationMock.mockImplementation(async () => {
      calls += 1;
      return calls >= 2;
    });
    registerBackgroundJobRunner("contacts:race", async (_payload, ctx) => {
      await ctx.complete({ label: "done" });
    });

    await executeJob("demo", "u-1", "job-1", "contacts", "race", {});
    expect(markCancellationMock).toHaveBeenCalledWith("demo", "job-1");
    expect(publishMock).toHaveBeenCalledWith(
      expect.objectContaining({ event: "job-cancelled", jobId: "job-1" }),
    );
    expect(publishMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ event: "job-completed" }),
    );
  });
});
