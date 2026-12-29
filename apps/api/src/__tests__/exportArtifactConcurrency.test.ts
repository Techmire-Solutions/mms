import { beforeEach, describe, expect, it, vi } from "vitest";
import { USER_EXPORT_ARTIFACTS_OBJECT_KEY } from "@mms/contracts";

const { store, deleteStorageObject, clearJobDownloads, mutex } = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  deleteStorageObject: vi.fn().mockResolvedValue(undefined),
  clearJobDownloads: vi.fn().mockResolvedValue(undefined),
  mutex: { tail: Promise.resolve() as Promise<unknown> },
}));

vi.mock("../db/documentStoreObjects.js", () => ({
  getObject: async (key: string) => store.get(key) ?? null,
  saveObject: async (key: string, value: unknown) => {
    store.set(key, value);
  },
}));
vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),

  withTenant: async (_tenant: string, callback: () => Promise<unknown>) => {
    // Serialize transactions the way a row lock does in Postgres.
    const run = mutex.tail.then(() => callback());
    mutex.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  },
}));
vi.mock("../db/ports/backgroundJobsPort.js", () => ({
  clearBackgroundJobDownloads: clearJobDownloads,
}));
vi.mock("../lib/tenantContext.js", () => ({
  getRequestTenant: () => "tenant-1",
}));
vi.mock("../config/storage.js", () => ({
  deleteStorageObject: (...args: unknown[]) => deleteStorageObject(...args),
}));

import {
  deleteExportArtifacts,
  purgeExpiredExportArtifacts,
  saveStreamedExportArtifact,
} from "../services/exportArtifactService.js";

type StoredMap = Record<string, Record<string, { key?: string }>>;

function storedMap(): StoredMap {
  return (store.get(USER_EXPORT_ARTIFACTS_OBJECT_KEY) as StoredMap | undefined) ?? {};
}

describe("export artifact registry concurrency", () => {
  beforeEach(() => {
    store.clear();
    deleteStorageObject.mockClear();
    clearJobDownloads.mockReset().mockResolvedValue(undefined);
    mutex.tail = Promise.resolve();
  });

  it("keeps both entries when two jobs finish concurrently", async () => {
    await Promise.all([
      saveStreamedExportArtifact("user-1", "job-a", {
        key: "tenants/tenant-1/exports/a.csv",
        storageType: "local",
        filename: "a.csv",
      }),
      saveStreamedExportArtifact("user-1", "job-b", {
        key: "tenants/tenant-1/exports/b.csv",
        storageType: "local",
        filename: "b.csv",
      }),
    ]);

    expect(Object.keys(storedMap()["user-1"] ?? {}).sort()).toEqual(["job-a", "job-b"]);
  });

  it("deletes the blob replaced by a retry", async () => {
    await saveStreamedExportArtifact("user-1", "job-a", {
      key: "tenants/tenant-1/exports/old.csv",
      storageType: "local",
      filename: "a.csv",
    });
    await saveStreamedExportArtifact("user-1", "job-a", {
      key: "tenants/tenant-1/exports/new.csv",
      storageType: "local",
      filename: "a.csv",
    });

    expect(deleteStorageObject).toHaveBeenCalledWith("tenants/tenant-1/exports/old.csv", "local");
    expect(storedMap()["user-1"]?.["job-a"]?.key).toBe("tenants/tenant-1/exports/new.csv");
  });

  it("removes artifacts and blobs for removed job ids in one pass", async () => {
    await saveStreamedExportArtifact("user-1", "job-a", {
      key: "tenants/tenant-1/exports/a.csv",
      storageType: "local",
      filename: "a.csv",
    });
    await saveStreamedExportArtifact("user-1", "job-b", {
      key: "tenants/tenant-1/exports/b.csv",
      storageType: "local",
      filename: "b.csv",
    });

    const removed = await deleteExportArtifacts("user-1", ["job-a", "job-b"]);

    expect(removed).toBe(2);
    expect(storedMap()["user-1"]).toBeUndefined();
    expect(deleteStorageObject).toHaveBeenCalledTimes(2);
  });

  it("purges expired artifacts and deletes their blobs", async () => {
    store.set(USER_EXPORT_ARTIFACTS_OBJECT_KEY, {
      "user-1": {
        "job-expired": {
          filename: "old.csv",
          expiresAt: new Date(Date.now() - 60_000).toISOString(),
          key: "tenants/tenant-1/exports/old.csv",
          storageType: "local",
        },
        "job-live": {
          filename: "live.csv",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          key: "tenants/tenant-1/exports/live.csv",
          storageType: "local",
        },
      },
    });

    const removed = await purgeExpiredExportArtifacts();

    expect(removed).toBe(1);
    expect(deleteStorageObject).toHaveBeenCalledWith("tenants/tenant-1/exports/old.csv", "local");
    expect(storedMap()["user-1"]).toEqual({
      "job-live": expect.objectContaining({ key: "tenants/tenant-1/exports/live.csv" }),
    });
  });

  const expiredArtifact = {
    filename: "old.csv",
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
    content: "id\n1",
  };

  it("withdraws the download from jobs whose file was purged", async () => {
    store.set(USER_EXPORT_ARTIFACTS_OBJECT_KEY, { "user-1": { "job-expired": expiredArtifact } });

    await purgeExpiredExportArtifacts();

    expect(clearJobDownloads).toHaveBeenCalledExactlyOnceWith("tenant-1", ["job-expired"]);
  });

  it("withdraws downloads dropped by the per-user cap, oldest first", async () => {
    const artifacts = Object.fromEntries(
      Array.from({ length: 11 }, (_, i) => [
        `job-${i}`,
        { ...expiredArtifact, expiresAt: new Date(Date.now() + (i + 1) * 60_000).toISOString() },
      ]),
    );
    store.set(USER_EXPORT_ARTIFACTS_OBJECT_KEY, { "user-1": artifacts });

    await purgeExpiredExportArtifacts();

    expect(clearJobDownloads).toHaveBeenCalledExactlyOnceWith("tenant-1", ["job-0"]);
  });

  it("keeps the download of an expired job that was just exported again", async () => {
    store.set(USER_EXPORT_ARTIFACTS_OBJECT_KEY, { "user-1": { "job-a": expiredArtifact } });

    await saveStreamedExportArtifact("user-1", "job-a", {
      key: "tenants/tenant-1/exports/a.csv",
      storageType: "local",
      filename: "a.csv",
    });

    expect(clearJobDownloads).not.toHaveBeenCalled();
  });

  it("still completes the purge when the job rows cannot be updated", async () => {
    clearJobDownloads.mockRejectedValue(new Error("db down"));
    store.set(USER_EXPORT_ARTIFACTS_OBJECT_KEY, { "user-1": { "job-expired": expiredArtifact } });

    await expect(purgeExpiredExportArtifacts()).resolves.toBe(1);
    expect(storedMap()["user-1"]).toBeUndefined();
  });
});
