import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getWorkerBuildId, readGitCommit, resetWorkerBuildIdForTests } from "../lib/workerBuild.js";

const SHA = "55dd50dfa41b76416e1c584b6928ccbc62dfd772";
const dirs: string[] = [];

function gitDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "mms-build-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.unstubAllEnvs();
  resetWorkerBuildIdForTests();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("readGitCommit", () => {
  it("given a detached HEAD, should return the commit", () => {
    const dir = gitDir();
    writeFileSync(join(dir, "HEAD"), `${SHA}\n`);
    expect(readGitCommit(dir)).toBe(SHA);
  });

  it("given a branch HEAD, should follow the ref", () => {
    const dir = gitDir();
    mkdirSync(join(dir, "refs/heads"), { recursive: true });
    writeFileSync(join(dir, "HEAD"), "ref: refs/heads/main\n");
    writeFileSync(join(dir, "refs/heads/main"), `${SHA}\n`);
    expect(readGitCommit(dir)).toBe(SHA);
  });

  it("given a missing checkout or a ref escaping the git dir, should return null", () => {
    const dir = gitDir();
    expect(readGitCommit(join(dir, "nope"))).toBeNull();
    writeFileSync(join(dir, "HEAD"), "ref: ../../etc/passwd\n");
    expect(readGitCommit(dir)).toBeNull();
  });
});

describe("getWorkerBuildId", () => {
  it("given MMS_BUILD_SHA, should return its short form", () => {
    vi.stubEnv("MMS_BUILD_SHA", SHA);
    expect(getWorkerBuildId()).toBe("55dd50dfa41b");
  });

  it("given a malformed MMS_BUILD_SHA and no checkout, should fall back without throwing", () => {
    vi.stubEnv("MMS_BUILD_SHA", "not a sha; rm -rf");
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(gitDir());
    expect(getWorkerBuildId()).toBe("unknown");
    cwd.mockRestore();
  });
});
