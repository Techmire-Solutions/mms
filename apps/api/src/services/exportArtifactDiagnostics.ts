import { USER_EXPORT_ARTIFACTS_OBJECT_KEY } from "@mms/contracts";
import { getObject } from "../db/documentStoreObjects.js";

/** Base text every "artifact missing" response starts with (clients match on it). */
export const MISSING_EXPORT_ARTIFACT_MESSAGE = "Export file not found or expired";

/** Which step of the export → download chain lost the file. */
export type MissingExportArtifactReason = "job-missing" | "unregistered" | "storage-missing";

/** Non-PII shape of the tenant's artifact registry, for diagnosing a missing download. */
export interface ExportArtifactRegistrySummary {
  /** Whether the tenant's registry document exists at all. */
  present: boolean;
  /** Artifacts registered for every user in the tenant. */
  total: number;
  /** Artifacts registered for the requesting user. */
  mine: number;
}

export async function describeExportArtifactRegistry(
  userId: string,
): Promise<ExportArtifactRegistrySummary> {
  const raw = await getObject(USER_EXPORT_ARTIFACTS_OBJECT_KEY);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { present: raw !== null && raw !== undefined, total: 0, mine: 0 };
  }
  let total = 0;
  let mine = 0;
  for (const [owner, artifacts] of Object.entries(raw as Record<string, unknown>)) {
    if (!artifacts || typeof artifacts !== "object" || Array.isArray(artifacts)) continue;
    const count = Object.keys(artifacts).length;
    total += count;
    if (owner === userId) mine += count;
  }
  return { present: true, total, mine };
}

/**
 * The 404 text for a missing artifact. It keeps the base message (clients retry on it) and
 * names the failing step, so a toast or screenshot shows the cause without server log access.
 */
export function missingExportArtifactMessage(
  reason: MissingExportArtifactReason,
  registry?: ExportArtifactRegistrySummary | null,
): string {
  const details = [`code: ${reason}`];
  if (registry) {
    details.push(
      registry.present
        ? `saved files: ${registry.total}, yours: ${registry.mine}`
        : "no saved-file registry",
    );
  }
  return `${MISSING_EXPORT_ARTIFACT_MESSAGE} (${details.join("; ")})`;
}
