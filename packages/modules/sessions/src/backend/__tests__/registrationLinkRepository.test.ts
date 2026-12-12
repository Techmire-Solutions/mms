import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError, NotFoundError } from "@mms/be-core/http/errors";

/**
 * SQL-shape + guard tests for `saveRegistrationLink` (the real-Postgres suite covers the data).
 *
 * Two defects are pinned here, both reproduced through the repository's own write path:
 *
 *  1. The upsert used `setWhere: isNull(deletedAt)`. Drizzle renders that as
 *     `ON CONFLICT … DO UPDATE SET … WHERE <cond>`, so editing a **soft-deleted** link matched the
 *     conflict, skipped the update, and returned the archived row's stale values with a 200 —
 *     a silent no-op write.
 *  2. Nothing verified `sessionId`. An unknown/foreign session id was written straight through
 *     (the row even satisfied its FK as long as the session existed anywhere in the workspace),
 *     and class ids were never checked to belong to that session.
 */

const select = vi.fn();
const insert = vi.fn();
const del = vi.fn();

const fakeTx = { select, insert, delete: del };

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),
  withTenant: vi.fn(async (_tenant: string, work: (tx: unknown) => Promise<unknown>) =>
    work(fakeTx),
  ),
  withTenantRead: vi.fn(async (_tenant: string, work: (tx: unknown) => Promise<unknown>) =>
    work(fakeTx),
  ),
}));

const { saveRegistrationLink } = await import("../repository/db/registrationLinkRepository.js");

/** Minimal chainable select stub: resolves to the queued row-set, in call order. */
function queueSelect(results: unknown[][]) {
  let call = 0;
  select.mockImplementation(() => {
    const rows = results[call++] ?? [];
    const chain: Record<string, unknown> = {};
    const self = () => chain;
    chain.from = self;
    chain.where = self;
    chain.orderBy = self;
    chain.groupBy = self;
    chain.limit = () => Promise.resolve(rows);
    chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(rows).then(resolve);
    return chain;
  });
}

function stubInsert() {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.values = self;
  chain.onConflictDoUpdate = self;
  chain.catch = () => Promise.resolve();
  chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(undefined).then(resolve);
  insert.mockImplementation(() => chain);
}

function stubDelete() {
  const chain: Record<string, unknown> = {};
  chain.where = () => Promise.resolve([]);
  del.mockImplementation(() => chain);
}

const baseInput = {
  id: "link-1",
  sessionId: "sess-1",
  title: "Intake",
  isActive: true,
  opensAt: null,
  closesAt: null,
  maxSubmissions: null,
  requiresReview: true,
  classIds: [] as string[],
  actorUserId: "user-1",
};

beforeEach(() => {
  vi.clearAllMocks();
  stubInsert();
  stubDelete();
});

describe("saveRegistrationLink", () => {
  it("refuses to edit an archived link instead of returning a stale 200", async () => {
    // existing row for this id + session, already soft-deleted
    queueSelect([[{ sessionId: "sess-1", deletedAt: new Date() }]]);

    await expect(saveRegistrationLink("tenant", { ...baseInput })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it("refuses a link whose id belongs to another session", async () => {
    queueSelect([[{ sessionId: "sess-other", deletedAt: null }]]);

    await expect(saveRegistrationLink("tenant", { ...baseInput })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("refuses an unknown target session", async () => {
    queueSelect([
      [], // no existing link
      [], // no such live session
    ]);

    await expect(saveRegistrationLink("tenant", { ...baseInput })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("refuses a class id that does not belong to the target session", async () => {
    queueSelect([
      [], // no existing link
      [{ id: "sess-1" }], // session exists
      [{ id: "class-1" }], // only class-1 belongs to it
    ]);

    await expect(
      saveRegistrationLink("tenant", { ...baseInput, classIds: ["class-1", "class-foreign"] }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("guards the archived case itself instead of relying on the upsert's `setWhere`", async () => {
    // A soft-deleted row for this id: the guard must reject *before* any insert is attempted,
    // which is what keeps the write from silently becoming a no-op.
    queueSelect([[{ sessionId: "sess-1" }]]);

    await expect(saveRegistrationLink("tenant", { ...baseInput })).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(insert).not.toHaveBeenCalled();
  });
});
