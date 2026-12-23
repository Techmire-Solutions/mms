import { describe, expect, it } from "vitest";
import { backgroundJobUpsertSchema } from "../schemas/backgroundJob.dto.js";

const job = {
  id: "tms:u1:job-1",
  moduleId: "contacts",
  kind: "import",
  status: "completed",
  label: "Imported 3 contacts",
  createdAt: "2026-12-23T14:02:42.195Z",
};

describe("backgroundJobUpsertSchema", () => {
  it("given a server job echoed with its version stamp, should still accept it", () => {
    expect(
      backgroundJobUpsertSchema.safeParse({ ...job, workerBuild: "55dd50dfa41b" }).success,
    ).toBe(true);
  });

  it("given an oversized version stamp, should reject it", () => {
    expect(
      backgroundJobUpsertSchema.safeParse({ ...job, workerBuild: "x".repeat(65) }).success,
    ).toBe(false);
  });
});
