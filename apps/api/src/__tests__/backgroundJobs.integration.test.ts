import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import type { BackgroundJobRecord } from "@mms/contracts";
import { teacherToken } from "./helpers/tokens.js";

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
  const demoWorkspace = {
    id: "ws-demo",
    subdomain: "demo",
    madrasaName: "Demo Madrasa",
    createdAt: "2026-01-01T00:00:00.000Z",
    enabled: true,
  };
  return {
    ...actual,
    getWorkspaceBySubdomain: vi
      .fn()
      .mockImplementation(async (subdomain: string) =>
        subdomain === "demo" ? demoWorkspace : null,
      ),
  };
});

const mockListUserBackgroundJobs = vi.fn();
const mockUpsertUserBackgroundJob = vi.fn();
const mockDismissUserBackgroundJob = vi.fn();
const mockClearFinishedUserBackgroundJobs = vi.fn();
const mockCancelUserBackgroundJob = vi.fn();
const mockPatchJob = vi.fn();

vi.mock("../services/backgroundJobService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/backgroundJobService.js")>();
  return {
    ...actual,
    getUserBackgroundJob: (...args: unknown[]) => mockGetUserBackgroundJob(...args),
    getUserBackgroundJobPayload: vi.fn().mockResolvedValue(null),
    listUserBackgroundJobs: (...args: unknown[]) => mockListUserBackgroundJobs(...args),
    upsertUserBackgroundJob: (...args: unknown[]) => mockUpsertUserBackgroundJob(...args),
    dismissUserBackgroundJob: (...args: unknown[]) => mockDismissUserBackgroundJob(...args),
    clearFinishedUserBackgroundJobs: (...args: unknown[]) =>
      mockClearFinishedUserBackgroundJobs(...args),
  };
});

const mockGetExportArtifact = vi.fn();
const mockDeleteExportArtifact = vi.fn();
const mockDeleteExportArtifacts = vi.fn();

vi.mock("../services/backgroundJobCancelService.js", () => ({
  cancelUserBackgroundJob: (...args: unknown[]) => mockCancelUserBackgroundJob(...args),
}));

vi.mock("../services/exportArtifactDiagnostics.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/exportArtifactDiagnostics.js")>()),
  // Another user's file is registered, none for this user: the response must say so.
  describeExportArtifactRegistry: vi.fn().mockResolvedValue({ present: true, total: 2, mine: 0 }),
}));

vi.mock("../services/exportArtifactService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/exportArtifactService.js")>();
  return {
    ...actual,
    getExportArtifact: (...args: unknown[]) => mockGetExportArtifact(...args),
    deleteExportArtifact: (...args: unknown[]) => mockDeleteExportArtifact(...args),
    deleteExportArtifacts: (...args: unknown[]) => mockDeleteExportArtifacts(...args),
    saveExportArtifact: vi.fn(),
  };
});

vi.mock("../services/backgroundJobPatch.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/backgroundJobPatch.js")>()),
  patchJob: (...args: unknown[]) => mockPatchJob(...args),
}));

const mockGetUserBackgroundJob = vi.fn();

const mockRecordModernAuditEvent = vi.hoisted(() => vi.fn());

vi.mock("@mms/be-core/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/be-core/audit")>()),
  recordModernAuditEvent: mockRecordModernAuditEvent,
}));

vi.mock("../services/backgroundJobWorkerService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/backgroundJobWorkerService.js")>();
  return {
    ...actual,
    getUserBackgroundJob: (...args: unknown[]) => mockGetUserBackgroundJob(...args),
    enqueueBackgroundJob: vi.fn(),
    registerBackgroundJobRunner: vi.fn(),
  };
});

const sampleJob: BackgroundJobRecord = {
  id: "job-1",
  moduleId: "contacts",
  kind: "export",
  status: "completed",
  label: "Exported 10 contacts",
  createdAt: "2026-06-26T12:00:00.000Z",
  completedAt: "2026-06-26T12:01:00.000Z",
  hasDownload: true,
};

describe("background jobs REST routes", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret";
    mockListUserBackgroundJobs.mockReset().mockResolvedValue([sampleJob]);
    mockUpsertUserBackgroundJob.mockReset().mockResolvedValue(sampleJob);
    mockDismissUserBackgroundJob.mockReset().mockResolvedValue("u-teacher");
    mockClearFinishedUserBackgroundJobs.mockReset().mockResolvedValue(["job-1"]);
    mockCancelUserBackgroundJob.mockReset();
    mockGetExportArtifact.mockReset().mockResolvedValue({
      filename: "contacts.csv",
      content: "id,name\n1,Ali",
      sha256: "b".repeat(64),
    });
    mockDeleteExportArtifact.mockReset().mockResolvedValue(undefined);
    mockDeleteExportArtifacts.mockReset().mockResolvedValue(1);
    mockGetUserBackgroundJob.mockReset().mockResolvedValue(sampleJob);
    mockPatchJob.mockReset().mockResolvedValue(sampleJob);
    mockRecordModernAuditEvent.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("GET /api/background-jobs requires auth", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs",
      headers: { host: "demo.localhost" },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("GET /api/background-jobs returns jobs list for authenticated user", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ jobs: [sampleJob] });
    expect(mockListUserBackgroundJobs).toHaveBeenCalledWith("u-teacher");
    await app.close();
  });

  it("POST /api/background-jobs/:id/cancel requests cancellation of a running job", async () => {
    const running = {
      ...sampleJob,
      moduleId: "students",
      status: "running" as const,
      completedAt: undefined,
      cancelRequestedAt: "2026-06-26T12:02:00.000Z",
      hasDownload: false,
    };
    mockGetUserBackgroundJob.mockResolvedValueOnce(running);
    mockCancelUserBackgroundJob.mockResolvedValueOnce({
      job: running,
      outcome: "requested",
      changed: true,
    });
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/background-jobs/job-1/cancel",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ job: running });
    expect(mockCancelUserBackgroundJob).toHaveBeenCalledWith("demo", "u-teacher", running);
    expect(mockRecordModernAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        tableName: "students",
        recordId: "job-1",
        actionType: "VIEW",
        newState: expect.objectContaining({ action: "students.export.cancel" }),
      }),
    );
    await app.close();
  });

  it("POST /api/background-jobs/:id/cancel reports an already-completed job as not cancellable", async () => {
    mockGetUserBackgroundJob.mockResolvedValueOnce({ ...sampleJob, moduleId: "students" });
    mockCancelUserBackgroundJob.mockResolvedValueOnce({
      job: { ...sampleJob, moduleId: "students" },
      outcome: "terminal",
      changed: false,
    });
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/background-jobs/job-1/cancel",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ type: "job_not_cancellable" });
    await app.close();
  });

  it("DELETE /api/background-jobs/:id refuses to dismiss an active job", async () => {
    mockGetUserBackgroundJob.mockResolvedValueOnce({ ...sampleJob, status: "running" });
    const app = await buildApp();
    const res = await app.inject({
      method: "DELETE",
      url: "/api/background-jobs/job-1",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(409);
    expect(mockDismissUserBackgroundJob).not.toHaveBeenCalled();
    await app.close();
  });

  it("GET /api/background-jobs/:id/download serves export artifact", async () => {
    mockGetUserBackgroundJob.mockResolvedValueOnce({ ...sampleJob, moduleId: "students" });
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1/download",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toBe(
      `attachment; filename="contacts.csv"; filename*=UTF-8''contacts.csv`,
    );
    expect(res.headers["cache-control"]).toBe("no-store, private");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-content-sha256"]).toBe("b".repeat(64));
    expect(res.body).toBe("id,name\n1,Ali");
    expect(mockGetExportArtifact).toHaveBeenCalledWith("u-teacher", "job-1");
    expect(mockRecordModernAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceSubdomain: "demo",
        tableName: "students",
        recordId: "job-1",
        actionType: "VIEW",
        realUserId: "u-teacher",
        newState: expect.objectContaining({ action: "students.export.download" }),
      }),
    );
    await app.close();
  });

  it("GET /api/background-jobs/:id/download serves a localized filename without a 500", async () => {
    mockGetUserBackgroundJob.mockResolvedValueOnce({ ...sampleJob, moduleId: "students" });
    mockGetExportArtifact.mockResolvedValueOnce({
      filename: "سجل_الرسائل.csv",
      content: "id,name\n1,Ali",
    });
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1/download",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-disposition"]).toContain("filename*=UTF-8''");
    expect(res.headers["content-disposition"]).toContain(encodeURIComponent("سجل_الرسائل.csv"));
    await app.close();
  });

  it("infers the JSON content type for an inline artifact without a stored content type", async () => {
    mockGetUserBackgroundJob.mockResolvedValueOnce({ ...sampleJob, moduleId: "students" });
    mockGetExportArtifact.mockResolvedValueOnce({
      filename: "students.json",
      content: '[{"Name":"Ali"}]',
    });
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1/download",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.body).toBe('[{"Name":"Ali"}]');
    await app.close();
  });

  it("GET /api/background-jobs/:id/download denies an artifact from a module the caller cannot export", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1/download",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      type: "forbidden",
      code: "PERMISSION_DENIED",
      moduleId: "contacts",
    });
    expect(mockGetExportArtifact).not.toHaveBeenCalled();
    await app.close();
  });

  it("GET /api/background-jobs/:id/download always returns UTF-8 CSV even when content is empty", async () => {
    mockGetUserBackgroundJob.mockResolvedValueOnce({ ...sampleJob, moduleId: "students" });
    mockGetExportArtifact.mockResolvedValueOnce({
      filename: "contacts-export.csv",
      content: "",
    });
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1/download",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toContain('filename="contacts-export.csv"');
    expect(res.body).toBe("");
    await app.close();
  });

  it("GET /api/background-jobs/:id returns single job detail", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ job: sampleJob });
    expect(mockGetUserBackgroundJob).toHaveBeenCalledWith("u-teacher", "job-1");
    await app.close();
  });

  it("PUT /api/background-jobs/:id updates job configuration", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "PUT",
      url: "/api/background-jobs/job-1",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(sampleJob),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ job: sampleJob });
    expect(mockUpsertUserBackgroundJob).toHaveBeenCalledWith("u-teacher", sampleJob);
    await app.close();
  });

  it("DELETE /api/background-jobs/:id dismisses job and deletes artifact", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "DELETE",
      url: "/api/background-jobs/job-1",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true });
    expect(mockDismissUserBackgroundJob).toHaveBeenCalledWith("u-teacher", "job-1");
    expect(mockDeleteExportArtifact).toHaveBeenCalledWith("u-teacher", "job-1");
    await app.close();
  });

  it("POST /api/background-jobs/clear-finished removes finished jobs", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/background-jobs/clear-finished",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true, removed: 1 });
    expect(mockClearFinishedUserBackgroundJobs).toHaveBeenCalledWith("u-teacher");
    expect(mockDeleteExportArtifacts).toHaveBeenCalledWith("u-teacher", ["job-1"]);
    await app.close();
  });

  it("handles and logs database errors across route handlers gracefully", async () => {
    const app = await buildApp();
    const headers = { host: "demo.localhost", authorization: `Bearer ${teacherToken(app)}` };
    const err = new Error("err");

    mockListUserBackgroundJobs.mockRejectedValueOnce(err);
    const r1 = await app.inject({ method: "GET", url: "/api/background-jobs", headers });
    mockGetUserBackgroundJob.mockRejectedValueOnce(err);
    const r2 = await app.inject({ method: "GET", url: "/api/background-jobs/job-1", headers });
    mockGetUserBackgroundJob.mockResolvedValueOnce(sampleJob);
    mockUpsertUserBackgroundJob.mockRejectedValueOnce(err);
    const r3 = await app.inject({
      method: "PUT",
      url: "/api/background-jobs/job-1",
      headers,
      payload: sampleJob,
    });
    mockDismissUserBackgroundJob.mockRejectedValueOnce(err);
    const r4 = await app.inject({ method: "DELETE", url: "/api/background-jobs/job-1", headers });
    mockClearFinishedUserBackgroundJobs.mockRejectedValueOnce(err);
    const r5 = await app.inject({
      method: "POST",
      url: "/api/background-jobs/clear-finished",
      headers,
    });
    mockGetUserBackgroundJob.mockRejectedValueOnce(err);
    const r6 = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1/download",
      headers,
    });

    for (const res of [r1, r2, r3, r4, r5, r6]) {
      expect(res.statusCode).toBe(500);
    }
    await app.close();
  });

  it("GET /api/background-jobs/:id/download clears the download flag when no artifact exists", async () => {
    mockGetUserBackgroundJob.mockResolvedValueOnce({ ...sampleJob, moduleId: "students" });
    mockGetExportArtifact.mockResolvedValueOnce(null);

    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1/download",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      type: "not_found",
      message: "Export file not found or expired (code: unregistered; saved files: 2, yours: 0)",
    });
    expect(mockPatchJob).toHaveBeenCalledWith("demo", "u-teacher", "job-1", {
      hasDownload: false,
    });
    await app.close();
  });

  it("GET /api/background-jobs/:id/download returns 404 when the local artifact file is missing", async () => {
    mockGetUserBackgroundJob.mockResolvedValueOnce({ ...sampleJob, moduleId: "students" });
    mockGetExportArtifact.mockResolvedValueOnce({
      filename: "contacts.csv",
      storageType: "local",
      key: "tenants/demo/exports/nonexistent-missing-export.csv",
      contentType: "text/csv; charset=utf-8",
    });

    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/background-jobs/job-1/download",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      type: "not_found",
      message: "Export file not found or expired (code: storage-missing)",
    });
    expect(mockPatchJob).toHaveBeenCalledWith("demo", "u-teacher", "job-1", {
      hasDownload: false,
    });
    await app.close();
  });
});
