import { describe, expect, it } from "vitest";
import { backgroundJobUpsertSchema } from "../schemas/backgroundJob.dto.js";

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
