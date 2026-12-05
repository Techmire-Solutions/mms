import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { withTenant } from "@mms/db/context";
import { students } from "@mms/db/schema/students";

describe("Row Level Security Concurrency Test", () => {
  it("prevents cross-tenant data leakage within the shared connection pool", async () => {
    const tenantA = "tenant-a";
    const tenantB = "tenant-b";
    const studentA = { id: randomUUID(), workspaceSubdomain: tenantA, grNumber: "GR-A-1" };
    const studentB = { id: randomUUID(), workspaceSubdomain: tenantB, grNumber: "GR-B-1" };

    // Seed records within tenant transactions.
    await withTenant(tenantA, (tx) => tx.insert(students).values(studentA));
    await withTenant(tenantB, (tx) => tx.insert(students).values(studentB));

    // Concurrently query across both tenants with explicit column projection (no SELECT *).
    const [resultA, resultB] = await Promise.all([
      withTenant(tenantA, (tx) =>
        tx
          .select({
            id: students.id,
            grNumber: students.grNumber,
            workspaceSubdomain: students.workspaceSubdomain,
          })
          .from(students),
      ),
      withTenant(tenantB, (tx) =>
        tx
          .select({
            id: students.id,
            grNumber: students.grNumber,
            workspaceSubdomain: students.workspaceSubdomain,
          })
          .from(students),
      ),
    ]);

    expect(resultA.every((s) => s.workspaceSubdomain === tenantA)).toBe(true);
    expect(resultB.every((s) => s.workspaceSubdomain === tenantB)).toBe(true);
    expect(resultA.find((s) => s.id === studentB.id)).toBeUndefined();
    expect(resultB.find((s) => s.id === studentA.id)).toBeUndefined();
  });
});
