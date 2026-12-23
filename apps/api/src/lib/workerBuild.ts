import { readFileSync } from "node:fs";
import { join } from "node:path";

const UNKNOWN_BUILD = "unknown";
const COMMIT_PATTERN = /^[0-9a-f]{7,40}$/i;
let cachedBuildId: string | null = null;

/**
 * Resolves the deployed commit from a checkout's `.git` directory. The deploy pins the
 * server checkout to `DEPLOY_SHA` with a detached HEAD, so HEAD usually holds the commit.
 */
export function readGitCommit(gitDir: string): string | null {
  try {
    const head = readFileSync(join(gitDir, "HEAD"), "utf8").trim();
    if (COMMIT_PATTERN.test(head)) return head;
    const ref = /^ref:\s*(\S+)$/.exec(head)?.[1];
    if (!ref || ref.includes("..")) return null;
    const commit = readFileSync(join(gitDir, ref), "utf8").trim();
    return COMMIT_PATTERN.test(commit) ? commit : null;
  } catch {
    return null;
  }
}

/** Short code version of this process (`MMS_BUILD_SHA`, else the checkout's HEAD), cached. */
export function getWorkerBuildId(): string {
  if (cachedBuildId) return cachedBuildId;
  const fromEnv = process.env.MMS_BUILD_SHA?.trim();
  const commit =
    fromEnv && COMMIT_PATTERN.test(fromEnv) ? fromEnv : readGitCommit(join(process.cwd(), ".git"));
  cachedBuildId = commit ? commit.slice(0, 12).toLowerCase() : UNKNOWN_BUILD;
  return cachedBuildId;
}

/** Test seam: forget the cached id. */
export function resetWorkerBuildIdForTests(): void {
  cachedBuildId = null;
}
