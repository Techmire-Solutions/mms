import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { computeTreeStamp, isStampSatisfied } from "./local-ci-stamp.mjs";

test("computeTreeStamp produces identical hash for identical file contents and base", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mms-stamp-"));
  try {
    fs.writeFileSync(path.join(dir, "a.ts"), "export const x = 1;\n");
    const first = computeTreeStamp({
      root: dir,
      base: "abc123",
      files: ["a.ts", "deleted.ts"],
      scope: "changed",
      buckets: "1,0,0,0",
    });
    const second = computeTreeStamp({
      root: dir,
      base: "abc123",
      files: ["deleted.ts", "a.ts"],
      scope: "changed",
      buckets: "1,0,0,0",
    });
    assert.equal(first, second);

    fs.writeFileSync(path.join(dir, "a.ts"), "export const x = 2;\n");
    const mutated = computeTreeStamp({
      root: dir,
      base: "abc123",
      files: ["a.ts", "deleted.ts"],
      scope: "changed",
      buckets: "1,0,0,0",
    });
    assert.notEqual(first, mutated);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("isStampSatisfied allows full/withDb stamp to satisfy basic parity push check", () => {
  const stamp = {
    treeKey: "k1",
    parity: true,
    withDb: true,
    withE2e: false,
    withLh: false,
    audited: true,
  };
  assert.equal(
    isStampSatisfied(stamp, {
      treeKey: "k1",
      parity: true,
      withDb: false,
      withE2e: false,
      withLh: false,
      needAudit: false,
    }),
    true,
  );
  assert.equal(
    isStampSatisfied(stamp, {
      treeKey: "k1",
      parity: true,
      withDb: false,
      withE2e: true,
      withLh: false,
      needAudit: false,
    }),
    false,
  );
  assert.equal(
    isStampSatisfied(stamp, {
      treeKey: "different",
      parity: true,
      withDb: false,
      withE2e: false,
      withLh: false,
      needAudit: false,
    }),
    false,
  );
});
