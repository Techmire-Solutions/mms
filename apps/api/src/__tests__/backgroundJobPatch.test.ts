import { beforeEach, describe, expect, it, vi } from "vitest";

const captured = vi.hoisted(() => ({ values: null as Record<string, unknown> | null }));

vi.mock("../db/ports/backgroundJobsPort.js", () => ({
  patchBackgroundJobRow: async (
    _tenant: string,
    _jobId: string,
    values: Record<string, unknown>,
  ) => {
    captured.values = values;
    return { id: "job-1" };
  },
  patchBackgroundJobRowIfNotCancelled: vi.fn(),
}));

vi.mock("../services/backgroundJobService.js", () => ({
  rowToJobRecord: (row: unknown) => row,
}));

import { patchJob } from "../services/backgroundJobPatch.js";

describe("patchJob", () => {
  beforeEach(() => {
    captured.values = null;
  });

  it("clears progress, cancellation and download state for a retried terminal job", async () => {
    await patchJob("demo", "u-1", "job-1", {
      status: "pending",
      progress: null,
      cancelRequestedAt: null,
      hasDownload: false,
    });

    expect(captured.values).toMatchObject({
      status: "pending",
      progressCurrent: null,
      progressTotal: null,
      cancelRequestedAt: null,
      hasDownload: false,
    });
  });

  it("writes a progress object and a cancellation timestamp when supplied", async () => {
    await patchJob("demo", "u-1", "job-1", {
      progress: { current: 2, total: 9 },
      cancelRequestedAt: "2026-01-01T00:01:00.000Z",
    });

    expect(captured.values).toMatchObject({
      progressCurrent: 2,
      progressTotal: 9,
      cancelRequestedAt: new Date("2026-01-01T00:01:00.000Z"),
    });
  });
});
