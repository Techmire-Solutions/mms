import { beforeEach, describe, expect, it } from "vitest";
import { BACKGROUND_JOB_ARTIFACT_TTL_MS, type BackgroundJobRecord } from "@mms/contracts";
import { summarizeBackgroundJobs } from "../components/backgroundJobsTraySummary";
import { mergeServerBackgroundJobs, upsertLocalBackgroundJob } from "./store";

function readyJob(id: string, ageMs: number): BackgroundJobRecord {
  const completedAt = new Date(Date.now() - ageMs).toISOString();
  return {
    id,
    moduleId: "contacts",
    kind: "export",
    status: "completed",
    label: id,
    hasDownload: true,
    createdAt: completedAt,
    completedAt,
  };
}

describe("mergeServerBackgroundJobs", () => {
  beforeEach(() => localStorage.clear());

  it("does not count expired files as ready, from the server or this device", () => {
    const expired = BACKGROUND_JOB_ARTIFACT_TTL_MS + 1_000;
    upsertLocalBackgroundJob(readyJob("local-expired", expired));

    const jobs = mergeServerBackgroundJobs([
      readyJob("fresh", 60_000),
      readyJob("server-expired", expired),
    ]);

    expect(jobs).toHaveLength(3);
    expect(summarizeBackgroundJobs(jobs)).toMatchObject({ downloads: 1, badgeCount: 1 });
  });
});
