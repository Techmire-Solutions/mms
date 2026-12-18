import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import { accountantToken, adminToken, auditorToken, teacherToken } from "./helpers/tokens.js";
import { getRequestTenant } from "../lib/tenantContext.js";

/**
 * HTTP coverage for the contact-wise commission routes (Obligations → Setup → Commission).
 *
 * Reading is open to receipt readers (the entry form needs the rates); writing is gated on the
 * module's setup privilege, both at the module-access gate and in the handler.
 */

vi.mock("../db/database.js", () => ({
  initDb: vi.fn().mockResolvedValue(undefined),
  pingDatabase: vi.fn().mockResolvedValue(true),
}));

vi.mock("../services/auth/authArtifactService.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/auth/authArtifactService.js")>()),
  deleteRefreshTokensForUser: vi.fn(),
  purgeExpiredAuthArtifacts: vi.fn().mockResolvedValue(undefined),
  putAuthArtifact: vi.fn(),
  takeAuthArtifact: vi.fn(),

  authArtifactUserScopeKey: vi.fn(() => ""),
  authArtifactWorkspaceScopeKey: vi.fn(() => ""),
  deleteAuthArtifact: vi.fn().mockResolvedValue(undefined),
  findAuthArtifactByLookupKey: vi.fn().mockResolvedValue(null),
  tryClaimAuthArtifactByLookupKey: vi.fn().mockResolvedValue(null),
  updateAuthArtifactPayload: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../services/workspaceService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/workspaceService.js")>();
  return {
    ...actual,
    getWorkspaceBySubdomain: vi
      .fn()
      .mockImplementation(async (subdomain: string) =>
        subdomain === "demo"
          ? { id: "ws-demo", subdomain: "demo", madrasaName: "Demo", enabled: true }
          : null,
      ),
  };
});

// `vi.mock` factories are hoisted, so everything they close over must be hoisted too.
const harness = vi.hoisted(() => ({
  calls: [] as Array<{ handler: string; tenant: string | null; args: unknown[] }>,
}));
const calls = harness.calls;
function record(handler: string, args: unknown[]) {
  calls.push({ handler, tenant: getRequestTenant(), args });
}

const commissionRow = {
  id: "cm-1",
  contact_id: "ct-1",
  percentage: 10,
  account_id: "acc-commission",
};

vi.mock("@mms/mod-obligations/backend/use-cases", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/mod-obligations/backend/use-cases")>();
  return {
    ...actual,
    obligationsUseCases: {
      ...actual.obligationsUseCases,
      runObligationsRead: (work: () => Promise<unknown>) => work(),
      loadContactCommissions: vi.fn().mockImplementation(async () => {
        record("loadCommissions", []);
        return [commissionRow];
      }),
      saveContactCommissions: vi.fn().mockImplementation(async (...args: unknown[]) => {
        record("saveCommissions", args);
        return [commissionRow];
      }),
      deleteContactCommission: vi.fn().mockImplementation(async (...args: unknown[]) => {
        record("deleteCommission", args);
      }),
    },
  };
});

const headers = (token: string) => ({ host: "demo.localhost", authorization: `Bearer ${token}` });
beforeEach(() => {
  calls.length = 0;
  vi.clearAllMocks();
});
afterEach(() => {
  calls.length = 0;
});

describe("GET /api/obligations/commissions", () => {
  it("given a receipt reader, should return the workspace's rates when listed", async () => {
    // Arrange
    const app = await buildApp();

    // Act
    const res = await app.inject({
      method: "GET",
      url: "/api/obligations/commissions",
      headers: headers(auditorToken(app)),
    });

    // Assert
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ commissions: [commissionRow] });
    expect(calls[0]).toMatchObject({ handler: "loadCommissions", tenant: "demo" });
    await app.close();
  });

  it("given a role without obligations access, should refuse with 403 when listed", async () => {
    // Arrange
    const app = await buildApp();

    // Act
    const res = await app.inject({
      method: "GET",
      url: "/api/obligations/commissions",
      headers: headers(teacherToken(app, { workspaceSubdomain: "demo" })),
    });

    // Assert
    expect(res.statusCode).toBe(403);
    expect(calls).toHaveLength(0);
    await app.close();
  });
});

describe("PUT /api/obligations/commissions/bulk", () => {
  it("given an admin, should save the rates in the caller's workspace", async () => {
    // Arrange
    const app = await buildApp();

    // Act
    const res = await app.inject({
      method: "PUT",
      url: "/api/obligations/commissions/bulk",
      headers: headers(adminToken(app)),
      payload: [commissionRow],
    });

    // Assert
    expect(res.statusCode).toBe(200);
    expect(calls[0]).toMatchObject({
      handler: "saveCommissions",
      tenant: "demo",
      args: [[commissionRow]],
    });
    await app.close();
  });

  it("given a receipt writer without the setup privilege, should refuse with 403 before saving", async () => {
    // Arrange
    const app = await buildApp();

    // Act
    const res = await app.inject({
      method: "PUT",
      url: "/api/obligations/commissions/bulk",
      headers: headers(accountantToken(app)),
      payload: [commissionRow],
    });

    // Assert
    expect(res.statusCode).toBe(403);
    expect(calls).toHaveLength(0);
    await app.close();
  });

  it.each([
    ["a zero percentage", [{ ...commissionRow, percentage: 0 }]],
    ["a percentage over 100", [{ ...commissionRow, percentage: 101 }]],
    ["a missing account", [{ ...commissionRow, account_id: "" }]],
    ["two rates for one contact", [commissionRow, { ...commissionRow, id: "cm-2" }]],
    ["a non-array body", { not: "an array" }],
  ])("given %s, should reject with 400 before saving", async (_label, payload) => {
    // Arrange
    const app = await buildApp();

    // Act
    const res = await app.inject({
      method: "PUT",
      url: "/api/obligations/commissions/bulk",
      headers: headers(adminToken(app)),
      payload,
    });

    // Assert
    expect(res.statusCode).toBe(400);
    expect(calls).toHaveLength(0);
    await app.close();
  });
});

describe("DELETE /api/obligations/commissions/:id", () => {
  it("given an admin, should remove the rate", async () => {
    // Arrange
    const app = await buildApp();

    // Act
    const res = await app.inject({
      method: "DELETE",
      url: "/api/obligations/commissions/cm-1",
      headers: headers(adminToken(app)),
    });

    // Assert
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true });
    expect(calls[0]).toMatchObject({ handler: "deleteCommission", tenant: "demo", args: ["cm-1"] });
    await app.close();
  });

  it("given a receipt writer without the setup privilege, should refuse with 403", async () => {
    // Arrange
    const app = await buildApp();

    // Act
    const res = await app.inject({
      method: "DELETE",
      url: "/api/obligations/commissions/cm-1",
      headers: headers(accountantToken(app)),
    });

    // Assert
    expect(res.statusCode).toBe(403);
    expect(calls).toHaveLength(0);
    await app.close();
  });
});
