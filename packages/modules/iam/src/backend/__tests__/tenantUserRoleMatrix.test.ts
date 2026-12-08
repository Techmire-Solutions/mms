import { describe, expect, it, vi } from "vitest";

vi.mock("@mms/db/context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/db/context")>();
  return {
    ...actual,
    withTenantRead: vi.fn(async (_tenant: string, callback: (tx: unknown) => Promise<unknown>) => {
      const rows = state.rows;
      const tx = {
        select: () => tx,
        from: () => tx,
        where: async () => rows,
      };
      return callback(tx);
    }),
  };
});

const state = vi.hoisted(() => ({ rows: [] as unknown[] }));

import { listTenantUserRoleRows } from "../tenant/repository/db/tenantUserRoleMatrix.js";

const PAST = "2020-01-01T23:59:59.999Z";
const FUTURE = "2999-01-01T23:59:59.999Z";

const baseRow = {
  deletedAt: null,
  mustChangePassword: false,
  rolePriorRole: null as string | null,
};

describe("listTenantUserRoleRows (request-time expiry)", () => {
  it("leaves a permanent role untouched", async () => {
    state.rows = [{ ...baseRow, id: "u-1", role: "teacher", status: "active", roleExpiry: null }];

    const [row] = await listTenantUserRoleRows("demo");
    expect(row).toMatchObject({ role: "teacher", status: "active", roleExpiry: null });
  });

  it("leaves a running temporary role untouched", async () => {
    state.rows = [
      { ...baseRow, id: "u-1", role: "registrar", status: "active", roleExpiry: FUTURE },
    ];

    const [row] = await listTenantUserRoleRows("demo");
    expect(row).toMatchObject({ role: "registrar", status: "active" });
  });

  it("applies a due expiry to the role the matrix reports", async () => {
    state.rows = [
      {
        ...baseRow,
        id: "u-1",
        role: "registrar",
        status: "active",
        roleExpiry: PAST,
        rolePriorRole: "teacher",
      },
    ];

    const [row] = await listTenantUserRoleRows("demo");
    expect(row).toMatchObject({ role: "teacher", status: "active" });
    // The raw markers stay on the row so the cached matrix can re-apply the rule.
    expect(row.roleExpiry).toBe(PAST);
    expect(row.rolePriorRole).toBe("teacher");
  });

  it("suspends a due expiry with no fallback role", async () => {
    state.rows = [{ ...baseRow, id: "u-1", role: "librarian", status: "active", roleExpiry: PAST }];

    const [row] = await listTenantUserRoleRows("demo");
    expect(row).toMatchObject({ role: "librarian", status: "suspended" });
  });

  it("never reverts a due expiry to a platform-managed role", async () => {
    state.rows = [
      {
        ...baseRow,
        id: "u-1",
        role: "admin",
        status: "active",
        roleExpiry: PAST,
        rolePriorRole: "super_admin",
      },
    ];

    const [row] = await listTenantUserRoleRows("demo");
    expect(row).toMatchObject({ role: "admin", status: "suspended" });
  });
});
