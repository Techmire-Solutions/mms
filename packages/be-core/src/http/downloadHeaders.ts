import { buildContentDisposition } from "./contentDisposition.js";

/**
 * Security headers for user-initiated export downloads.
 *
 * Exports contain workspace PII, so they must never be stored by a shared cache or
 * sniffed as a different content type. Callers apply this immediately before sending
 * the body, after authorization, artifact lookup and audit have succeeded.
 */
export function applyPrivateDownloadHeaders(
  reply: { header: (name: string, value: string) => unknown },
  options: { contentType: string; filename: string; checksum?: string },
): void {
  reply.header("Content-Type", options.contentType);
  reply.header("Content-Disposition", buildContentDisposition(options.filename));
  reply.header("Cache-Control", "no-store, private");
  reply.header("X-Content-Type-Options", "nosniff");
  if (options.checksum) reply.header("X-Content-SHA256", options.checksum);
}
