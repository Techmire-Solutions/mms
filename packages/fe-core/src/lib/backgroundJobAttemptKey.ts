/**
 * Idempotency-key lifecycle shared by server import/export attempts.
 *
 * - Ambiguous outcome (for example a poll timeout): keep the key so a retry dedupes onto the
 *   original job.
 * - Definite failure/success or a changed scope/file signature: rotate the key.
 */
export interface BackgroundJobAttempt {
  readonly key: string;
  readonly signature: string;
}

/** Returns the retained attempt for the same signature, else a fresh one. */
export function nextBackgroundJobAttempt(
  previous: BackgroundJobAttempt | null,
  signature: string,
  createKey: () => string = () => crypto.randomUUID(),
): BackgroundJobAttempt {
  if (previous && previous.signature === signature) return previous;
  return { key: createKey(), signature };
}

/** Stable fingerprint of what is being transferred (scope + payload). */
export function backgroundJobAttemptSignature(scope: string, payload: unknown): string {
  return `${scope}:${stableStringify(payload)}`;
}

/** Order-insensitive JSON for small request objects (filter maps, id lists, row descriptors). */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "";
  if (Array.isArray(value)) return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}
