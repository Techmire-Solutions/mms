import { describe, expect, it } from "vitest";
import { backgroundJobUpsertSchema } from "../schemas/backgroundJob.dto.js";
import {
  BACKGROUND_JOB_ARTIFACT_TTL_MS,
  withLiveDownload,
  type BackgroundJobRecord,
} from "./backgroundJobTypes.js";

const baseJob = {
  id: "job-1",
  moduleId: "contacts",
  kind: "export",
  label: "Export",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("background job status contracts", () => {
  it("accepts cancelled as a terminal status on client-synced jobs", () => {
    const parsed = backgroundJobUpsertSchema.parse({ ...baseJob, status: "cancelled" });
    expect(parsed.status).toBe("cancelled");
  });

  it("rejects pending because clients may not forge queued server work", () => {
    expect(() => backgroundJobUpsertSchema.parse({ ...baseJob, status: "pending" })).toThrow();
  });
});

describe("withLiveDownload", () => {
  const completedAt = "2026-01-01T00:00:00.000Z";
  const expiresAt = Date.parse(completedAt) + BACKGROUND_JOB_ARTIFACT_TTL_MS;
  const ready: BackgroundJobRecord = {
    ...baseJob,
    status: "completed",
    hasDownload: true,
    completedAt,
  };

  it("keeps the download until the file's lifetime ends", () => {
    expect(withLiveDownload(ready, expiresAt - 1)).toBe(ready);
  });

  it("withdraws the download once the file has expired", () => {
    expect(withLiveDownload(ready, expiresAt)).toEqual({ ...ready, hasDownload: false });
  });

  it("leaves jobs without a file or a readable completion time untouched", () => {
    const noFile = { ...ready, hasDownload: false };
    const noDate = { ...ready, completedAt: undefined };
    expect(withLiveDownload(noFile, expiresAt)).toBe(noFile);
    expect(withLiveDownload(noDate, expiresAt)).toBe(noDate);
  });
});
