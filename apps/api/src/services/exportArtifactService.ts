import { BACKGROUND_JOB_ARTIFACT_TTL_MS, USER_EXPORT_ARTIFACTS_OBJECT_KEY } from "@mms/contracts";
import { createHash } from "node:crypto";
import { getObject, saveObject } from "../db/documentStoreObjects.js";
import { withTenant } from "@mms/db/context";
import { logger } from "@mms/be-core/logger";
import { clearBackgroundJobDownloads } from "../db/ports/backgroundJobsPort.js";
import { getRequestTenant } from "../lib/tenantContext.js";
import { deleteStorageObject } from "../config/storage.js";

import {
  artifactBlob,
  normalizeStorageType,
  parseArtifactMap,
  pruneExpired,
  type BlobRef,
  type ExportArtifact,
  type UserArtifactMap,
} from "./exportArtifactRegistry.js";

export type { ExportArtifact };

const STORAGE_KEY = USER_EXPORT_ARTIFACTS_OBJECT_KEY;
/** Per-artifact content cap so a single cross-user document cannot grow unbounded. */
const MAX_ARTIFACT_BYTES = 25 * 1024 * 1024;

export type ExportArtifactResult = Omit<ExportArtifact, "expiresAt">;

type ArtifactMutation<T> = { result: T; blobs?: BlobRef[] };

function sha256Hex(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

async function deleteBlobsBestEffort(blobs: BlobRef[]): Promise<void> {
  if (blobs.length === 0) return;
  await Promise.allSettled(blobs.map((blob) => deleteStorageObject(blob.key, blob.storageType)));
}

/** Withdraws the download flag of jobs whose artifact is gone; a failure never fails the caller. */
async function clearDroppedDownloads(
  tenant: string,
  droppedJobIds: string[],
  live: UserArtifactMap,
): Promise<void> {
  // A re-exported job drops its expired file and stores a new one under the same id.
  const goneIds = droppedJobIds.filter(
    (jobId) => !Object.values(live).some((artifacts) => artifacts[jobId]),
  );
  if (goneIds.length === 0) return;
  try {
    await clearBackgroundJobDownloads(tenant, goneIds);
  } catch (error) {
    logger.warn({ err: error }, "Failed to withdraw downloads of removed export artifacts");
  }
}

/**
 * Serializes a load/prune/mutate/save cycle behind a row lock so concurrent
 * workers cannot lose each other's artifact entries.
 */
async function mutateArtifactMap<T>(
  mutate: (artifacts: UserArtifactMap) => ArtifactMutation<T>,
): Promise<T> {
  const tenant = getRequestTenant();
  if (!tenant) {
    throw new Error("Tenant context is required to persist export artifacts");
  }

  const committed = await withTenant(tenant, async () => {
    const raw = await getObject(STORAGE_KEY, { forUpdate: true });
    const { cleaned, droppedBlobs, droppedJobIds } = pruneExpired(parseArtifactMap(raw));
    const mutation = mutate(cleaned);
    await saveObject(STORAGE_KEY, cleaned, { skipTitleCase: true });
    return {
      result: mutation.result,
      blobs: [...droppedBlobs, ...(mutation.blobs ?? [])],
      droppedJobIds,
      cleaned,
    };
  });

  // Blob deletion happens after commit so slow storage I/O never holds the row lock.
  await deleteBlobsBestEffort(committed.blobs);
  await clearDroppedDownloads(tenant, committed.droppedJobIds, committed.cleaned);
  return committed.result;
}

export async function saveExportArtifact(
  userId: string,
  jobId: string,
  content: string,
  filename: string,
  contentType?: string,
  options: { encoding?: "base64"; sha256?: string } = {},
): Promise<void> {
  if (Buffer.byteLength(content, "utf8") > MAX_ARTIFACT_BYTES) {
    throw new Error(
      `Export artifact exceeds maximum of ${MAX_ARTIFACT_BYTES} bytes and cannot be stored.`,
    );
  }
  await mutateArtifactMap((artifactsByUser) => {
    const userArtifacts = artifactsByUser[userId] ?? {};
    const replaced = artifactBlob(userArtifacts[jobId]);
    userArtifacts[jobId] = {
      content,
      filename,
      expiresAt: new Date(Date.now() + BACKGROUND_JOB_ARTIFACT_TTL_MS).toISOString(),
      sha256: options.sha256 ?? sha256Hex(content),
      ...(options.encoding ? { contentEncoding: options.encoding } : {}),
      ...(contentType ? { contentType } : {}),
    };
    artifactsByUser[userId] = userArtifacts;
    return { result: undefined, blobs: replaced ? [replaced] : [] };
  });
}

export async function getExportArtifact(
  userId: string,
  jobId: string,
): Promise<ExportArtifactResult | null> {
  const raw = await getObject(STORAGE_KEY);
  const { cleaned, droppedBlobs } = pruneExpired(parseArtifactMap(raw));
  await deleteBlobsBestEffort(droppedBlobs);
  let artifact = cleaned[userId]?.[jobId];
  if (!artifact) {
    for (const userMap of Object.values(cleaned)) {
      if (userMap[jobId]) {
        artifact = userMap[jobId];
        break;
      }
    }
  }
  if (!artifact) return null;
  return {
    filename: artifact.filename,
    sha256:
      artifact.sha256 ??
      (typeof artifact.content === "string" ? sha256Hex(artifact.content) : undefined),
    content: artifact.content,
    ...(artifact.contentEncoding === "base64" ? { contentEncoding: "base64" as const } : {}),
    storageType: normalizeStorageType(artifact.storageType),
    key: artifact.key,
    contentType: artifact.contentType,
  };
}

/**
 * Stores a streamed export artifact by its blob-storage key (S3 or local) instead
 * of buffering the full content in the doc store. Callers stream the artifact to
 * storage (e.g. via `uploadStreamToStorage`) and persist only the reference here.
 */
export async function saveStreamedExportArtifact(
  userId: string,
  jobId: string,
  info: {
    key: string;
    storageType: "s3" | "local";
    filename: string;
    contentType?: string;
    sha256?: string;
  },
): Promise<void> {
  await mutateArtifactMap((artifactsByUser) => {
    const userArtifacts = artifactsByUser[userId] ?? {};
    const replaced = artifactBlob(userArtifacts[jobId]);
    userArtifacts[jobId] = {
      filename: info.filename,
      expiresAt: new Date(Date.now() + BACKGROUND_JOB_ARTIFACT_TTL_MS).toISOString(),
      key: info.key,
      storageType: info.storageType,
      ...(info.contentType ? { contentType: info.contentType } : {}),
      ...(info.sha256 ? { sha256: info.sha256 } : {}),
    };
    artifactsByUser[userId] = userArtifacts;
    return {
      result: undefined,
      blobs: replaced && replaced.key !== info.key ? [replaced] : [],
    };
  });
}

/**
 * Prunes every expired (and over-cap) artifact in the current tenant, deleting
 * their blobs after the registry commit. The scheduled sweep calls this once per
 * workspace; it intentionally does not take a user id.
 */
export async function purgeExpiredExportArtifacts(): Promise<number> {
  const tenant = getRequestTenant();
  if (!tenant) {
    throw new Error("Tenant context is required to purge export artifacts");
  }

  const committed = await withTenant(tenant, async () => {
    const raw = await getObject(STORAGE_KEY, { forUpdate: true });
    const { cleaned, droppedBlobs, droppedJobIds } = pruneExpired(parseArtifactMap(raw));
    if (droppedJobIds.length > 0) await saveObject(STORAGE_KEY, cleaned, { skipTitleCase: true });
    return { blobs: droppedBlobs, droppedJobIds, cleaned };
  });

  await deleteBlobsBestEffort(committed.blobs);
  await clearDroppedDownloads(tenant, committed.droppedJobIds, committed.cleaned);
  return committed.droppedJobIds.length;
}

export async function deleteExportArtifact(userId: string, jobId: string): Promise<void> {
  await mutateArtifactMap((artifactsByUser) => {
    let userArtifacts = artifactsByUser[userId];
    let artifact = userArtifacts?.[jobId];
    if (!artifact) {
      for (const map of Object.values(artifactsByUser)) {
        if (map[jobId]) {
          userArtifacts = map;
          artifact = map[jobId];
          break;
        }
      }
    }
    if (!userArtifacts || !artifact) return { result: undefined };
    const blob = artifactBlob(artifact);
    delete userArtifacts[jobId];
    if (Object.keys(userArtifacts).length === 0) {
      for (const [key, map] of Object.entries(artifactsByUser)) {
        if (map === userArtifacts) {
          delete artifactsByUser[key];
          break;
        }
      }
    }
    return { result: undefined, blobs: blob ? [blob] : [] };
  });
}

/** Deletes artifacts for many removed jobs in one locked registry update. */
export async function deleteExportArtifacts(userId: string, jobIds: string[]): Promise<number> {
  const uniqueIds = [...new Set(jobIds.map((id) => id.trim()).filter(Boolean))];
  if (uniqueIds.length === 0) return 0;
  return mutateArtifactMap((artifactsByUser) => {
    const userArtifacts = artifactsByUser[userId];
    if (!userArtifacts) return { result: 0 };
    const blobs: BlobRef[] = [];
    let removed = 0;
    for (const jobId of uniqueIds) {
      const artifact = userArtifacts[jobId];
      if (!artifact) continue;
      const blob = artifactBlob(artifact);
      if (blob) blobs.push(blob);
      delete userArtifacts[jobId];
      removed++;
    }
    if (removed > 0 && Object.keys(userArtifacts).length === 0) delete artifactsByUser[userId];
    return { result: removed, blobs };
  });
}
