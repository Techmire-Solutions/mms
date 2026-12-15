import { createHash } from "node:crypto";
import { canonicalizeJson } from "@mms/contracts";

/**
 * Stable non-PII fingerprint for an idempotent background-job request.
 *
 * The digest covers only the operation-defining fields (for example import rows plus the
 * source-row offset, or export query/columns/filename). Labels, trace ids and language are
 * deliberately excluded so UI retries remain idempotent.
 */
export function buildPayloadDigest(value: unknown): string {
  return createHash("sha256").update(canonicalizeJson(value)).digest("hex");
}
