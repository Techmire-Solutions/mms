import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  active: false,
  guardCalls: [] as Array<{
    tenant: string;
    statementTimeoutMs?: number;
    lockTimeoutMs?: number;
  }>,
  executeCalls: 0,
}));

const fakeTx = {
  execute: vi.fn(async () => {
    state.executeCalls += 1;
    return { rows: [{ tenant: "acme", bypass: "off" }] };
  }),
};

const fakeClient = {
  execute: fakeTx.execute,
  transaction: vi.fn(async (work: (tx: typeof fakeTx) => Promise<unknown>, _options?: unknown) => {
    state.active = true;
    try {
      return await work(fakeTx);
    } finally {
      state.active = false;
    }
  }),
};

vi.mock("../dbConnection.js", () => ({
  activeDb: () => fakeClient,
  getReadReplicaDb: () => fakeClient,
  hasActiveTransaction: () => state.active,
  withActiveTransaction: async (_tx: unknown, work: () => Promise<unknown>) => work(),
}));

vi.mock("../tenantTransactionGuards.js", () => ({
  applyTenantTransactionGuards: async (
    _tx: unknown,
    tenant: string,
    options?: { statementTimeoutMs?: number; lockTimeoutMs?: number },
  ) => {
    state.guardCalls.push({
      tenant,
      statementTimeoutMs: options?.statementTimeoutMs,
      lockTimeoutMs: options?.lockTimeoutMs,
    });
  },
}));

vi.mock("../commitScope.js", () => ({
  createCommitScope: () => ({}),
  discardCommitScope: () => undefined,
  flushCommitScope: async () => undefined,
  runInCommitScope: async (_scope: unknown, work: () => Promise<unknown>) => work(),
}));

vi.mock("../runtime/telemetry.js", () => ({
  tracer: {
    withSpan: async (_name: string, _attributes: unknown, work: () => Promise<unknown>) => work(),
  },
}));

import { withTenant } from "../tenant-context.js";

describe("withTenant nested scope reuse", () => {
  beforeEach(() => {
    state.active = false;
    state.guardCalls.length = 0;
    state.executeCalls = 0;
    fakeClient.transaction.mockClear();
  });

  it("reuses the active transaction's RLS scope for a same-tenant read", async () => {
    const innerTx = await withTenant(
      "acme",
      async (tx) => withTenant("acme", async () => tx, { readOnly: true }),
      { readOnly: true },
    );
    expect(innerTx).toBe(fakeTx);
    // One guard application for the outer transaction; the nested read skipped
    // the capture + re-apply + restore round trips.
    expect(state.guardCalls).toEqual([{ tenant: "acme" }]);
    expect(state.executeCalls).toBe(0);
  });

  it("still re-applies and restores when the nested tenant differs", async () => {
    await withTenant("acme", async () => {
      await withTenant("beta", async () => undefined);
    });

    expect(state.guardCalls.map((call) => call.tenant)).toEqual(["acme", "beta", "acme"]);
    expect(state.executeCalls).toBe(1);
  });

  it("re-applies when the nested access mode differs", async () => {
    await withTenant("acme", async () => {
      await withTenant("acme", async () => undefined, { readOnly: true });
    });

    expect(state.guardCalls.map((call) => call.tenant)).toEqual(["acme", "acme", "acme"]);
    expect(state.executeCalls).toBe(1);
  });

  it("re-applies when the nested call asks for different timeouts", async () => {
    await withTenant("acme", async () => {
      await withTenant("acme", async () => undefined, { statementTimeoutMs: 1_000 });
    });

    expect(state.guardCalls).toHaveLength(3);
    expect(state.executeCalls).toBe(1);
  });
});
