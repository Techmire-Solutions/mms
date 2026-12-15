import { describe, it, expect, vi, beforeEach } from "vitest";
import { PassThrough } from "node:stream";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  uploadStreamToStorage,
  readStreamFromStorage,
  resolveLocalArtifactPath,
} from "../config/storage.js";
import {
  saveExportArtifact,
  saveStreamedExportArtifact,
  getExportArtifact,
  deleteExportArtifact,
} from "../services/exportArtifactService.js";
import { USER_EXPORT_ARTIFACTS_OBJECT_KEY } from "@mms/contracts";

// In-memory doc-store object map (mirrors the locked tenant object read/write).
const { mockStore } = vi.hoisted(() => ({ mockStore: new Map<string, unknown>() }));
vi.mock("../db/documentStoreObjects.js", () => ({
  getObject: async (key: string) => mockStore.get(key) ?? null,
  saveObject: async (key: string, value: unknown) => {
    mockStore.set(key, value);
  },
}));
vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),

  withTenant: async (_tenant: string, callback: (tx: unknown) => Promise<unknown>) => callback({}),
}));
vi.mock("../lib/tenantContext.js", () => ({
  getRequestTenant: () => "tenant-1",
}));

async function collectStream(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream as AsyncIterable<Buffer>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

describe("streamed export artifacts", () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it("uploadStreamToStorage writes CSV to local storage and can be read back as a stream", async () => {
    const passThrough = new PassThrough();
    const uploadPromise = uploadStreamToStorage(
      "tenant-1",
      "keys/artifact-1.csv",
      passThrough,
      "text/csv",
    );
    passThrough.write("id,name\n1,Ali\n2,Sara");
    passThrough.end();
    const { key, storageType } = await uploadPromise;

    expect(key).toContain("artifact-1.csv");
    expect(storageType).toBe("local");

    const stream = await readStreamFromStorage(key, storageType);
    expect(await collectStream(stream)).toBe("id,name\n1,Ali\n2,Sara");
  });

  it("saveStreamedExportArtifact persists only the key (no content) and get/delete lifecycle works", async () => {
    const passThrough = new PassThrough();
    const uploadPromise = uploadStreamToStorage(
      "tenant-1",
      "keys/artifact-2.csv",
      passThrough,
      "text/csv",
    );
    passThrough.write("a,b\n1,2");
    passThrough.end();
    const { key, storageType } = await uploadPromise;

    await saveStreamedExportArtifact("user-1", "job-1", {
      key,
      storageType,
      filename: "contacts.csv",
      contentType: "text/csv; charset=utf-8",
    });

    const artifactMap = mockStore.get(USER_EXPORT_ARTIFACTS_OBJECT_KEY) as {
      "user-1": Record<string, unknown>;
    };
    expect(artifactMap?.["user-1"]?.["job-1"]).toBeDefined();
    const stored = artifactMap["user-1"]["job-1"] as Record<string, unknown>;
    // Content is NOT buffered — only the storage reference is kept.
    expect("content" in stored).toBe(false);
    expect(stored.key).toBe(key);

    const artifact = await getExportArtifact("user-1", "job-1");
    expect(artifact?.key).toBe(key);
    expect(artifact?.storageType).toBe("local");
    expect(artifact?.contentType).toContain("text/csv");

    const stream = await readStreamFromStorage(artifact!.key!, artifact!.storageType!);
    expect(await collectStream(stream)).toBe("a,b\n1,2");

    // Deleting the artifact also removes the streamed blob from local storage.
    const blobPath = resolveLocalArtifactPath(key);
    expect(existsSync(blobPath)).toBe(true);
    await deleteExportArtifact("user-1", "job-1");
    expect(existsSync(blobPath)).toBe(false);

    expect(await getExportArtifact("user-1", "job-1")).toEqual(null);
  });

  it("stores and returns the inline artifact SHA-256 checksum", async () => {
    const content = "id,name\n1,Ali";
    await saveExportArtifact("user-inline", "job-inline", content, "inline.csv");
    const artifact = await getExportArtifact("user-inline", "job-inline");
    expect(artifact?.sha256).toBe(createHash("sha256").update(content, "utf8").digest("hex"));
  });

  it("stores an optional content type on inline artifacts", async () => {
    await saveExportArtifact(
      "user-json",
      "job-json",
      "[]",
      "rows.json",
      "application/json; charset=utf-8",
    );
    const artifact = await getExportArtifact("user-json", "job-json");
    expect(artifact?.contentType).toBe("application/json; charset=utf-8");
  });

  it("persists a checksum supplied for a streamed artifact", async () => {
    const checksum = "a".repeat(64);
    await saveStreamedExportArtifact("user-streamed", "job-streamed", {
      key: "tenants/tenant-1/exports/hash.csv",
      storageType: "local",
      filename: "hash.csv",
      sha256: checksum,
    });
    const artifact = await getExportArtifact("user-streamed", "job-streamed");
    expect(artifact?.sha256).toBe(checksum);
  });

  it("resolves artifact across user buckets in tenant when user identity varies", async () => {
    await saveStreamedExportArtifact("user-effective-id", "job-mismatch", {
      key: "tenants/tenant-1/exports/test-effective.csv",
      storageType: "local",
      filename: "test-effective.csv",
    });

    const artifact = await getExportArtifact("user-auth-id", "job-mismatch");
    expect(artifact?.filename).toBe("test-effective.csv");
    expect(artifact?.key).toBe("tenants/tenant-1/exports/test-effective.csv");

    await deleteExportArtifact("user-auth-id", "job-mismatch");
    expect(await getExportArtifact("user-auth-id", "job-mismatch")).toEqual(null);
  });

  it("supports multiple sequential exports for the same user and normalizes legacy title-cased storageType", async () => {
    for (const index of [1, 2, 3]) {
      const passThrough = new PassThrough();
      const uploadPromise = uploadStreamToStorage(
        "tenant-1",
        `keys/multi-export-${index}.csv`,
        passThrough,
        "text/csv; charset=utf-8",
      );
      passThrough.write(`id,name\n${index},Contact ${index}`);
      passThrough.end();
      const { key, storageType } = await uploadPromise;

      await saveStreamedExportArtifact("user-multi", `job-multi-${index}`, {
        key,
        storageType,
        filename: `contacts-${index}.csv`,
        contentType: "text/csv; charset=utf-8",
      });
    }

    for (const index of [1, 2, 3]) {
      const artifact = await getExportArtifact("user-multi", `job-multi-${index}`);
      expect(artifact?.storageType).toBe("local");
      expect(artifact?.filename).toBe(`contacts-${index}.csv`);
      const stream = await readStreamFromStorage(artifact!.key!, artifact!.storageType!);
      expect(await collectStream(stream)).toBe(`id,name\n${index},Contact ${index}`);
      await deleteExportArtifact("user-multi", `job-multi-${index}`);
    }

    // Legacy row corrupted by applyTitleCaseRecursive ("S3" / "Local") self-heals on read.
    mockStore.set(USER_EXPORT_ARTIFACTS_OBJECT_KEY, {
      "user-legacy": {
        "job-legacy-s3": {
          filename: "contacts.csv",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          key: "tenants/tenant-1/exports/legacy.csv",
          storageType: "S3",
          contentType: "text/csv; charset=utf-8",
        },
      },
    });
    const healed = await getExportArtifact("user-legacy", "job-legacy-s3");
    expect(healed?.storageType).toBe("s3");
  });

  it("readStreamFromStorage rejects synchronously with ENOENT for missing local artifacts", async () => {
    await expect(
      readStreamFromStorage("tenants/tenant-1/exports/does-not-exist.csv", "local"),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });
});
