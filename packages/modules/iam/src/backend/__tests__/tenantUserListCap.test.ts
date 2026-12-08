import { describe, expect, it, vi } from "vitest";
import {
  listTenantUsersByWorkspace,
  MAX_WORKSPACE_USER_ROWS,
} from "../tenant/repository/db/tenantUserRepositoryHydrate.js";

const state = vi.hoisted(() => ({ rows: [] as unknown[] }));

vi.mock("@mms/db/context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/db/context")>();
  return {
    ...actual,
    withTenantRead: vi.fn(async (_tenant: string, callback: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        select: () => tx,
        from: () => tx,
        where: () => tx,
        limit: () => tx,
        offset: async () => state.rows,
      };
      return callback(tx);
    }),
  };
});

describe("listTenantUsersByWorkspace row ceiling", () => {
  it("throws instead of silently truncating a workspace above the cap", async () => {
    state.rows = [{ id: "u-1" }, { id: "u-2" }, { id: "u-3" }];

    await expect(listTenantUsersByWorkspace("demo", { limit: 2 })).rejects.toMatchObject({
      statusCode: 500,
      type: "workspace_user_list_truncated",
    });
  });

  it("returns every row when the page is complete", async () => {
    state.rows = [
      {
        id: "u-1",
        workspaceSubdomain: "demo",
        loginEmail: "a@demo.local",
        passwordHash: "salt:hash",
        name: "A",
        role: "teacher",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        mustChangePassword: false,
      },
    ];

    const rows = await listTenantUsersByWorkspace("demo", { limit: 2 });
    expect(rows.map((row) => row.id)).toEqual(["u-1"]);
  });

  it("documents the ceiling used by whole-workspace reads", () => {
    expect(MAX_WORKSPACE_USER_ROWS).toBe(5000);
  });
});
