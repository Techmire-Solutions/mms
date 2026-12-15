import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  purge: vi.fn(),
  seenTenants: [] as string[],
  acquire: vi.fn(),
}));

vi.mock("@mms/db/client", () => ({
  activeDb: () => ({ select: mocks.select }),
}));
vi.mock("@mms/db/schema/platform", () => ({
  workspaces: { subdomain: "subdomain" },
}));
vi.mock("@mms/be-core/http", () => ({
  runWithTenant: (tenant: string, fn: () => Promise<unknown>) => {
    mocks.seenTenants.push(tenant);
    return fn();
  },
}));
vi.mock("@mms/be-core/queues/leaderElection", () => ({
  LEADER_LOCK_EXPORT_ARTIFACT_PURGE: 1,
  tryAcquireLeaderLease: mocks.acquire,
}));
vi.mock("../services/exportArtifactService.js", () => ({
  purgeExpiredExportArtifacts: mocks.purge,
}));

import {
  purgeExpiredExportArtifactsAcrossTenants,
  startExportArtifactPurgeScheduler,
} from "../services/exportArtifactPurgeScheduler.js";

beforeEach(() => {
  mocks.select.mockReset();
  mocks.select.mockReturnValue({
    from: vi.fn().mockResolvedValue([{ subdomain: "demo" }, { subdomain: "acme" }]),
  });
  mocks.purge.mockReset();
  mocks.seenTenants.length = 0;
  mocks.acquire.mockReset();
});

describe("export artifact purge scheduler", () => {
  it("sweeps every tenant and sums the removed artifacts", async () => {
    mocks.purge.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    const log = { info: vi.fn(), warn: vi.fn() };

    const removed = await purgeExpiredExportArtifactsAcrossTenants(log, 2);

    expect(removed).toBe(3);
    expect(mocks.seenTenants).toEqual(["demo", "acme"]);
    expect(mocks.purge).toHaveBeenCalledTimes(2);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("returns a stop function without running a destructive sweep on creation", () => {
    const log = { info: vi.fn(), warn: vi.fn() };
    const stop = startExportArtifactPurgeScheduler(log, { intervalMs: 60_000 });
    expect(typeof stop).toBe("function");
    stop();
    expect(mocks.purge).not.toHaveBeenCalled();
  });
});
