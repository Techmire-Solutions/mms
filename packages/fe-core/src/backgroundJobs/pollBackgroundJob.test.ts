import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BackgroundJobRecord } from "@mms/contracts";

const { apiJson, upsertLocalBackgroundJob } = vi.hoisted(() => ({
  apiJson: vi.fn(),
  upsertLocalBackgroundJob: vi.fn(),
}));

vi.mock("../api/client", () => ({ apiJson }));
vi.mock("./store", () => ({ upsertLocalBackgroundJob }));

import { BackgroundJobCancelledError, pollBackgroundJobUntilDone } from "./pollBackgroundJob";

const baseJob: BackgroundJobRecord = {
  id: "job-1",
  moduleId: "students",
  kind: "export",
  status: "running",
  label: "Export",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("pollBackgroundJobUntilDone", () => {
  beforeEach(() => {
    apiJson.mockReset();
    upsertLocalBackgroundJob.mockReset();
  });

  it("terminates immediately when the job was cancelled", async () => {
    apiJson.mockResolvedValue({ job: { ...baseJob, status: "cancelled" } });

    await expect(pollBackgroundJobUntilDone("job-1")).rejects.toBeInstanceOf(
      BackgroundJobCancelledError,
    );
    expect(apiJson).toHaveBeenCalledTimes(1);
  });

  it("returns a completed job", async () => {
    apiJson.mockResolvedValue({ job: { ...baseJob, status: "completed" } });

    await expect(pollBackgroundJobUntilDone("job-1")).resolves.toMatchObject({
      id: "job-1",
      status: "completed",
    });
  });
});
