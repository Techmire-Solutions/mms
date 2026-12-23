import { describe, expect, it, vi } from "vitest";

vi.mock("@mms/db/context", () => ({ withTenant: vi.fn() }));
vi.mock("../db/repositories/backgroundJobCleanupRepository.js", () => ({
  resolveEffectiveTenantUserId: vi.fn(),
}));

import { rowToJobRecord } from "../db/repositories/backgroundJobQueryRepository.js";

const row = {
  id: "job-1",
  moduleId: "contacts",
  kind: "import",
  status: "completed",
  label: "Imported 3 contacts",
  createdAt: "2026-12-23T14:02:42.195Z",
};

describe("rowToJobRecord workerBuild", () => {
  it("given a stamped job, should expose which code finished it", () => {
    expect(rowToJobRecord({ ...row, workerBuild: "55dd50dfa41b" }).workerBuild).toBe(
      "55dd50dfa41b",
    );
  });

  it("given a job finished by an older process, should leave workerBuild absent", () => {
    expect(rowToJobRecord({ ...row, workerBuild: null })).not.toHaveProperty("workerBuild");
  });
});
