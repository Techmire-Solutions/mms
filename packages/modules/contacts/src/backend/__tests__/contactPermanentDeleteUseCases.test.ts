import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError } from "@mms/be-core/http/errors";
import type { ContactsRepository } from "../repository/index.js";
import {
  bulkPermanentDeleteContacts,
  permanentDeleteContactById,
} from "../use-cases/contactPermanentDeleteUseCases.js";

const mocks = vi.hoisted(() => ({
  emitOutboxEvents: vi.fn().mockResolvedValue(undefined),
  recordModernAuditEvent: vi.fn().mockResolvedValue({
    id: 1,
    hashPrevious: "0",
    hashCurrent: "1",
    canonicalPayload: "{}",
  }),
  broadcastCollection: vi.fn().mockResolvedValue(undefined),
  invalidateDuplicateScanCache: vi.fn().mockResolvedValue(undefined),
  deleteReturning: vi.fn<() => Promise<Array<{ id: string }>>>(),
  txExecute: vi.fn().mockResolvedValue({ rows: [] }),
  txObj: {} as Record<string, unknown>,
}));

vi.mock("@mms/be-core/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/be-core/http")>()),
  getRequestTenant: () => "demo",
}));

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),
  withTenant: async (_tenant: string, cb: (tx: unknown) => Promise<unknown>) => cb(mocks.txObj),
}));

vi.mock("@mms/be-core/data/outbox", () => ({
  emitOutboxEvents: (...args: unknown[]) => mocks.emitOutboxEvents(...args),
}));

vi.mock("@mms/be-core/audit", () => ({
  recordModernAuditEvent: (...args: unknown[]) => mocks.recordModernAuditEvent(...args),
}));

vi.mock("@mms/be-core/realtime", () => ({
  broadcastCollection: (...args: unknown[]) => mocks.broadcastCollection(...args),
}));

vi.mock("../use-cases/contactDuplicateScanUseCases.js", () => ({
  invalidateDuplicateScanCache: (...args: unknown[]) => mocks.invalidateDuplicateScanCache(...args),
}));

describe("contactPermanentDeleteUseCases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteReturning.mockResolvedValue([{ id: "c-trashed" }]);
    mocks.txObj = {
      execute: mocks.txExecute,
      update: () => ({
        set: () => ({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: mocks.deleteReturning,
        }),
      }),
    };
  });

  it("passes the active tenant transaction explicitly to emitOutboxEvents and recordModernAuditEvent", async () => {
    const repo = {
      findDeleteBlockers: vi.fn().mockResolvedValue([]),
      guardDeleteDependents: vi.fn().mockResolvedValue(undefined),
    } as unknown as ContactsRepository;

    const deleted = await permanentDeleteContactById("c-trashed", "u-admin", repo);

    expect(deleted).toBe(true);
    // Outbox MUST receive `tx` as its 2nd argument so FORCE RLS never rejects on bare pool!
    expect(mocks.emitOutboxEvents).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          type: "entity.hard_purge",
          payload: expect.objectContaining({
            entityType: "contacts",
            entityId: "c-trashed",
            tenantId: "demo",
          }),
        }),
      ],
      mocks.txObj,
    );
    // Audit event MUST receive `tx` as its 1st argument so it joins the transaction cleanly!
    expect(mocks.recordModernAuditEvent).toHaveBeenCalledWith(
      mocks.txObj,
      expect.objectContaining({
        workspaceSubdomain: "demo",
        tableName: "contacts",
        recordId: "c-trashed",
        actionType: "DELETE",
      }),
    );
  });

  it("translates PostgreSQL 23503 foreign_key_violation (e.g. obligation_collections donor receipt) into ConflictError (409) instead of 500", async () => {
    const pgFkError = Object.assign(
      new Error(
        'update or delete on table "contacts" violates foreign key constraint "obligation_collections_sender_fk"',
      ),
      { code: "23503", constraint: "obligation_collections_sender_fk" },
    );
    mocks.deleteReturning.mockRejectedValueOnce(pgFkError);

    const repo = {
      findDeleteBlockers: vi.fn().mockResolvedValue([]),
      guardDeleteDependents: vi.fn().mockResolvedValue(undefined),
    } as unknown as ContactsRepository;

    await expect(permanentDeleteContactById("c-donor", "u-admin", repo)).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it("bulkPermanentDeleteContacts reports FK-restricted contacts in blocked instead of crashing with 500", async () => {
    const repo = {
      findDeleteBlockers: vi.fn().mockResolvedValue([
        {
          contactId: "c-donor",
          kind: "obligation",
          message: "Cannot delete contact linked to donation/obligation receipts.",
        },
      ]),
    } as unknown as ContactsRepository;

    const res = await bulkPermanentDeleteContacts(["c-donor", "c-trashed"], "u-admin", repo);
    expect(res.succeeded).toBe(1);
    expect(res.failed).toBe(1);
    expect(res.blocked).toEqual([
      {
        id: "c-donor",
        message: "Cannot delete contact linked to donation/obligation receipts.",
      },
    ]);
  });
});
