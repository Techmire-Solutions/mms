import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ inTenantTransaction: false }));

const fakeRow = {
  id: 1,
  workspaceSubdomain: "demo",
  tableName: "students",
  recordId: "s-1",
  actionType: "UPDATE",
  realUserId: "u-1",
  impersonatedUserId: null,
  ipAddress: null,
  clientApp: null,
  sessionId: null,
  correlationId: null,
  apiEndpoint: null,
  httpMethod: null,
  oldState: "enc:subject:s-1:aa:bb:cc",
  newState: null,
  hashPrevious: "0".repeat(64),
  hashCurrent: "a".repeat(64),
  verificationStatus: "PENDING",
  transactionTimestamp: new Date("2026-10-29T12:00:00.000Z"),
};

const fakeDb = {
  select: () => ({
    from: () => ({
      where: () => ({
        orderBy: () => ({
          limit: async () => [fakeRow],
        }),
      }),
    }),
  }),
};

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),

  withTenantRead: async (_tenant: string, cb: (db: unknown) => Promise<unknown>) => {
    state.inTenantTransaction = true;
    try {
      return await cb(fakeDb);
    } finally {
      state.inTenantTransaction = false;
    }
  },
}));

const subjectKeys = new Map([["s-1", Buffer.from("subject-key")]]);

vi.mock("@mms/be-core/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/be-core/audit")>()),
  parseEncryptedSubjectState: (value: unknown) =>
    typeof value === "string" && value.startsWith("enc:subject:") ? { subjectId: "s-1" } : null,
  getExistingSubjectKeysBatch: async (_tenant: string, _ids: readonly string[]) => {
    // The bug: key loading ran after the transaction callback returned, so the
    // lookup hit the root pool with no tenant GUC.
    if (!state.inTenantTransaction) throw new Error("keys loaded outside the tenant transaction");
    return subjectKeys;
  },
  decryptSubjectAuditStateWithKey: (value: string, key: Buffer | null) => {
    if (!state.inTenantTransaction) throw new Error("decrypt ran outside the tenant transaction");
    return key ? `decrypted:${value}` : "[DATA_SHREDDED]";
  },
}));

import { listAuditEventsForExport } from "@mms/mod-audit/backend/repository";

describe("audit export tenant scope", () => {
  it("decrypts subject state inside the tenant transaction", async () => {
    const [row] = await listAuditEventsForExport("demo");
    expect(row?.oldState).toBe(`decrypted:${fakeRow.oldState}`);
    expect(row?.newState).toBeNull();
    expect(state.inTenantTransaction).toBe(false);
  });
});
