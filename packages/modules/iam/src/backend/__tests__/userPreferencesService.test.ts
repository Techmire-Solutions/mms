import { beforeEach, describe, expect, it, vi } from "vitest";
import { runWithTenant } from "@mms/be-core/http";

const mocks = vi.hoisted(() => ({
  getUserModulePreferencesRow: vi.fn(),
  upsertUserModulePreferencesWithOcc: vi.fn(),
  invalidateTenantRbac: vi.fn().mockResolvedValue(undefined),
  broadcastCollection: vi.fn().mockResolvedValue(undefined),
  mergeWorkspaceRolesForPrefsSave: vi.fn(async (incoming) => incoming),
}));

vi.mock("../tenant/repository/db/userModulePreferencesRepository.js", () => ({
  getUserModulePreferencesByWorkspace: vi.fn(),
  upsertUserModulePreferences: vi.fn(),
  getUserModulePreferencesRow: mocks.getUserModulePreferencesRow,
  upsertUserModulePreferencesWithOcc: mocks.upsertUserModulePreferencesWithOcc,
}));

vi.mock("../tenant/deps.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../tenant/deps.js")>()),
  invalidateTenantRbac: mocks.invalidateTenantRbac,
  mergeWorkspaceRolesForPrefsSave: mocks.mergeWorkspaceRolesForPrefsSave,
}));

vi.mock("@mms/be-core/realtime", () => ({
  broadcastCollection: mocks.broadcastCollection,
}));

import {
  loadUserModulePreferences,
  saveUserModulePreferences,
} from "../tenant/services/userPreferencesService.js";

describe("userPreferencesService OCC and role normalization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads preferences alongside updatedAt OCC timestamp", async () => {
    const ts = new Date("2026-12-01T10:00:00.000Z");
    mocks.getUserModulePreferencesRow.mockResolvedValue({
      preferences: { requireEmailVerification: true, workspaceRoles: [] },
      updatedAt: ts,
    });

    const loaded = await runWithTenant("demo", () => loadUserModulePreferences());
    expect(loaded).toMatchObject({
      requireEmailVerification: true,
      updatedAt: ts.toISOString(),
    });
  });

  it("throws 409 conflict when expectedUpdatedAt fails OCC check", async () => {
    const ts = new Date("2026-12-01T10:00:00.000Z");
    mocks.getUserModulePreferencesRow.mockResolvedValue({
      preferences: { requireEmailVerification: false, workspaceRoles: [] },
      updatedAt: ts,
    });
    mocks.upsertUserModulePreferencesWithOcc.mockResolvedValue({ status: "conflict" });

    await expect(
      runWithTenant("demo", () =>
        saveUserModulePreferences(
          { requireEmailVerification: false },
          { actorRole: "admin", expectedUpdatedAt: "2020-01-01T00:00:00.000Z" },
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 409, type: "conflict" });
    expect(mocks.invalidateTenantRbac).not.toHaveBeenCalled();
  });
});
