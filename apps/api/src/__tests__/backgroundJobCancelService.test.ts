import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BackgroundJobRecord } from "@mms/contracts";

const { getJobMock, requestMock, markMock, publishMock, queueGetJobMock, removeMock } = vi.hoisted(
  () => ({
    getJobMock: vi.fn(),
    requestMock: vi.fn(),
    markMock: vi.fn(),
    publishMock: vi.fn().mockResolvedValue(undefined),
    queueGetJobMock: vi.fn(),
    removeMock: vi.fn().mockResolvedValue(undefined),
  }),
);

vi.mock("../services/backgroundJobService.js", () => ({
  getUserBackgroundJob: getJobMock,
}));
vi.mock("../services/backgroundJobCancellationService.js", () => ({
  requestBackgroundJobCancellation: requestMock,
  markBackgroundJobCancelled: markMock,
}));
vi.mock("../worker/queues/index.js", () => ({
  resolveQueueNameForJob: () => "queue",
  getQueue: () => ({ getJob: queueGetJobMock }),
}));
vi.mock("../worker/pubsub/jobPubSub.js", () => ({
  publishJobEvent: publishMock,
}));

import { cancelUserBackgroundJob } from "../services/backgroundJobCancelService.js";

const pendingJob: BackgroundJobRecord = {
  id: "job-1",
  moduleId: "students",
  kind: "export",
  status: "pending",
  label: "Exporting students",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const runningJob: BackgroundJobRecord = { ...pendingJob, status: "running" };

describe("cancelUserBackgroundJob", () => {
  beforeEach(() => {
    getJobMock.mockReset();
    requestMock.mockReset();
    markMock.mockReset();
    publishMock.mockClear();
    queueGetJobMock.mockReset();
    removeMock.mockClear();
  });

  it("removes a waiting job from BullMQ and marks it cancelled immediately", async () => {
    const requested = {
      ...pendingJob,
      cancelRequestedAt: "2026-01-01T00:00:01.000Z",
    };
    const cancelled = {
      ...requested,
      status: "cancelled" as const,
      completedAt: "2026-01-01T00:00:02.000Z",
    };
    requestMock.mockResolvedValue(requested);
    queueGetJobMock.mockResolvedValue({
      getState: async () => "waiting",
      remove: removeMock,
    });
    markMock.mockResolvedValue(cancelled);

    const result = await cancelUserBackgroundJob("demo", "u-1", pendingJob);

    expect(result).toMatchObject({ outcome: "cancelled", changed: true, job: cancelled });
    expect(requestMock).toHaveBeenCalledWith("demo", "job-1");
    expect(queueGetJobMock).toHaveBeenCalledWith("job-1");
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(markMock).toHaveBeenCalledWith("demo", "job-1");
    expect(publishMock).toHaveBeenCalledWith(
      expect.objectContaining({ event: "job-cancelled", jobId: "job-1", moduleId: "students" }),
    );
  });

  it("requests cancellation of a running job and leaves the worker to acknowledge it", async () => {
    const requested = {
      ...runningJob,
      cancelRequestedAt: "2026-01-01T00:00:01.000Z",
    };
    requestMock.mockResolvedValue(requested);

    const result = await cancelUserBackgroundJob("demo", "u-1", runningJob);

    expect(result).toMatchObject({ outcome: "requested", changed: true, job: requested });
    expect(queueGetJobMock).not.toHaveBeenCalled();
    expect(markMock).not.toHaveBeenCalled();
    expect(publishMock).not.toHaveBeenCalled();
  });

  it("leaves an active queued job for the worker when BullMQ cannot remove it", async () => {
    requestMock.mockResolvedValue({
      ...pendingJob,
      cancelRequestedAt: "2026-01-01T00:00:01.000Z",
    });
    queueGetJobMock.mockResolvedValue({
      getState: async () => "active",
      remove: removeMock,
    });

    const result = await cancelUserBackgroundJob("demo", "u-1", pendingJob);

    expect(result.outcome).toBe("requested");
    expect(removeMock).not.toHaveBeenCalled();
    expect(markMock).not.toHaveBeenCalled();
  });

  it("does not touch a completed job", async () => {
    const completed: BackgroundJobRecord = {
      ...pendingJob,
      status: "completed",
      completedAt: "2026-01-01T00:00:05.000Z",
    };

    const result = await cancelUserBackgroundJob("demo", "u-1", completed);

    expect(result).toMatchObject({ outcome: "terminal", changed: false, job: completed });
    expect(requestMock).not.toHaveBeenCalled();
    expect(queueGetJobMock).not.toHaveBeenCalled();
  });

  it("is idempotent for an already-cancelled job", async () => {
    const cancelled: BackgroundJobRecord = {
      ...pendingJob,
      status: "cancelled",
      completedAt: "2026-01-01T00:00:05.000Z",
    };

    const result = await cancelUserBackgroundJob("demo", "u-1", cancelled);

    expect(result).toMatchObject({ outcome: "already_cancelled", changed: false, job: cancelled });
    expect(requestMock).not.toHaveBeenCalled();
  });
});
