import { describe, expect, it } from "vitest";
import type { BackgroundJobRecord, BackgroundJobStatus } from "@mms/contracts";
import { summarizeBackgroundJobs } from "./backgroundJobsTraySummary";

function job(id: string, status: BackgroundJobStatus, hasDownload = false): BackgroundJobRecord {
  return {
    id,
    kind: "export",
    label: id,
    status,
    moduleId: "contacts",
    createdAt: "2026-12-17T00:00:00.000Z",
    hasDownload,
  };
}

describe("summarizeBackgroundJobs", () => {
  it("has no badge for an empty tray", () => {
    expect(summarizeBackgroundJobs([])).toEqual({
      active: 0,
      downloads: 0,
      failed: 0,
      badgeCount: 0,
      badgeTone: "default",
    });
  });

  it("badges running work while it is in flight", () => {
    const summary = summarizeBackgroundJobs([
      job("a", "running"),
      job("b", "pending"),
      job("c", "completed", true),
      job("d", "failed"),
    ]);
    expect(summary).toMatchObject({ active: 2, downloads: 1, failed: 1, badgeCount: 2 });
    expect(summary.badgeTone).toBe("default");
  });

  it("badges ready downloads plus failures once nothing runs", () => {
    const summary = summarizeBackgroundJobs([
      job("a", "completed", true),
      job("b", "completed", true),
      job("c", "completed"),
      job("d", "cancelled"),
      job("e", "failed"),
    ]);
    expect(summary).toMatchObject({ active: 0, downloads: 2, failed: 1, badgeCount: 3 });
    expect(summary.badgeTone).toBe("destructive");
  });
});
