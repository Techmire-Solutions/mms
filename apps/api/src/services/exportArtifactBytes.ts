import type { ExportArtifactResult } from "./exportArtifactService.js";

/** Bytes of an inline artifact (base64 for binary formats such as Excel, UTF-8 text otherwise). */
export function inlineArtifactBytes(
  artifact: Pick<ExportArtifactResult, "content" | "contentEncoding">,
): Buffer | null {
  if (typeof artifact.content !== "string") return null;
  return artifact.contentEncoding === "base64"
    ? Buffer.from(artifact.content, "base64")
    : Buffer.from(artifact.content, "utf8");
}
