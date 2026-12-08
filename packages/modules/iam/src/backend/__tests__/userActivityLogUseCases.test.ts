import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordUserActivityLog } from "../tenant/use-cases/userActivityLogUseCases.js";
import type { UsersRepository } from "../tenant/repository/usersRepository.js";

const mocks = vi.hoisted(() => ({
  recordModernAuditEvent: vi.fn().mockResolvedValue({
    hashPrevious: "g",
    hashCurrent: "h",
    canonicalPayload: "{}",
  }),
  broadcastCollection: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@mms/be-core/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/be-core/audit")>()),
  recordModernAuditEvent: mocks.recordModernAuditEvent,
}));

vi.mock("@mms/be-core/realtime", () => ({
  broadcastCollection: mocks.broadcastCollection,
}));

function createMinimalRepo(): UsersRepository {
  return {
    bulkSaveActivityLogs: vi.fn().mockResolvedValue(undefined),
  } as unknown as UsersRepository;
}

describe("recordUserActivityLog audit integrity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("targets tenant_users with target recordId, subjectId, ip, and omits raw PII detail from newState", async () => {
    const repo = createMinimalRepo();

    await recordUserActivityLog(
      repo,
      "demo",
      "actor-admin-1",
      "update",
      "Updated user Amina Khan (amina@demo.org)",
      "203.0.113.9",
      {
        targetUserId: "target-user-42",
        changedFields: ["role", "status"],
      },
    );

    expect(mocks.recordModernAuditEvent).toHaveBeenCalledTimes(1);
    const [, auditInput] = mocks.recordModernAuditEvent.mock.calls[0] ?? [];
    expect(auditInput).toMatchObject({
      workspaceSubdomain: "demo",
      tableName: "tenant_users",
      recordId: "target-user-42",
      realUserId: "actor-admin-1",
      subjectId: "target-user-42",
      ipAddress: "203.0.113.9",
    });
    const newState = (auditInput as { newState?: Record<string, unknown> }).newState ?? {};
    expect(newState).not.toHaveProperty("detail");
    expect(JSON.stringify(newState)).not.toContain("amina@demo.org");
    expect(JSON.stringify(newState)).not.toContain("Amina Khan");
    expect(newState.changedFields).toEqual(["role", "status"]);
  });

  it("enlists the log and audit rows in the caller's transaction", async () => {
    const repo = createMinimalRepo();
    const mutationTx = { marker: "mutation-tx" };

    await recordUserActivityLog(
      repo,
      "demo",
      "actor-admin-1",
      "delete",
      "Deleted user u-target",
      "203.0.113.9",
      { targetUserId: "u-target" },
      mutationTx as never,
    );

    expect(repo.bulkSaveActivityLogs).toHaveBeenCalledWith("demo", [
      expect.objectContaining({ action: "delete", module: "users" }),
    ]);
    // The audit event must use the mutation transaction, not a fresh one.
    expect(mocks.recordModernAuditEvent.mock.calls[0]?.[0]).toBe(mutationTx);
    expect(mocks.recordModernAuditEvent).toHaveBeenCalledTimes(1);
  });
});
