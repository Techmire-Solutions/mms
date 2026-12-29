const MAX_USER_ARTIFACTS = 10;

export interface ExportArtifact {
  filename: string;
  expiresAt: string;
  /** SHA-256 of the uncompressed artifact bytes, for tamper-evident downloads. */
  sha256?: string;
  /** Legacy inline content (buffered doc-store artifact). */
  content?: string;
  /** `base64` when `content` holds binary bytes (an inline Excel file); text otherwise. */
  contentEncoding?: "base64";
  /** Streaming artifact stored in blob storage (S3 or local). */
  storageType?: "s3" | "local";
  key?: string;
  contentType?: string;
}

export type UserArtifactMap = Record<string, Record<string, ExportArtifact>>;
export type BlobRef = { key: string; storageType: "s3" | "local" };

export function parseArtifactMap(raw: unknown): UserArtifactMap {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as UserArtifactMap;
  }
  return {};
}

export function normalizeStorageType(value: unknown): "s3" | "local" | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === "s3" || normalized === "local") return normalized;
  return undefined;
}

export function artifactBlob(artifact: ExportArtifact | undefined): BlobRef | null {
  const storageType = normalizeStorageType(artifact?.storageType);
  if (!artifact?.key || !storageType) return null;
  return { key: artifact.key, storageType };
}

/**
 * Drops expired artifacts and enforces the per-user artifact cap without
 * performing I/O, so it can run while the registry row is locked.
 */
export function pruneExpired(allArtifacts: UserArtifactMap): {
  cleaned: UserArtifactMap;
  droppedBlobs: BlobRef[];
  droppedJobIds: string[];
} {
  const now = Date.now();
  const cleaned: UserArtifactMap = {};
  const droppedBlobs: BlobRef[] = [];
  const droppedJobIds: string[] = [];
  for (const [user, artifacts] of Object.entries(allArtifacts)) {
    if (!artifacts || typeof artifacts !== "object" || Array.isArray(artifacts)) continue;
    const entries = Object.entries(artifacts);
    const activeEntries = entries
      .filter(([, artifact]) => artifact && new Date(artifact.expiresAt).getTime() > now)
      .sort((a, b) => new Date(b[1].expiresAt).getTime() - new Date(a[1].expiresAt).getTime())
      .slice(0, MAX_USER_ARTIFACTS)
      .map(([key, artifact]): [string, ExportArtifact] => {
        const storageType = normalizeStorageType(artifact.storageType);
        return [key, storageType ? { ...artifact, storageType } : artifact];
      });
    const activeKeys = new Set(activeEntries.map(([key]) => key));
    for (const [key, artifact] of entries) {
      if (!activeKeys.has(key)) {
        droppedJobIds.push(key);
        const blob = artifactBlob(artifact);
        if (blob) droppedBlobs.push(blob);
      }
    }
    if (activeEntries.length > 0) {
      cleaned[user] = Object.fromEntries(activeEntries);
    }
  }
  return { cleaned, droppedBlobs, droppedJobIds };
}
