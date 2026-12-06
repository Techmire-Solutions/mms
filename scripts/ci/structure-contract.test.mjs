import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { PROJECT_ROOTS } from "../check-topology.mjs";

/**
 * Guards the structure contract against doc/gate drift: the closed root set lives in
 * two places — `mms-structure-naming` §1 (what an agent reads) and `PROJECT_ROOTS`
 * (what `check:topology` enforces). Editing one without the other is the bug this
 * test exists to catch, so it fails closed when either side loses its declaration.
 */

const ROOT = process.cwd();
const RULE = path.join(ROOT, ".cursor/rules/mms-structure-naming.mdc");
const START = "<!-- structure-roots:start -->";
const END = "<!-- structure-roots:end -->";

function declaredRoots() {
  assert.ok(fs.existsSync(RULE), "missing .cursor/rules/mms-structure-naming.mdc");
  return parseRoots(fs.readFileSync(RULE, "utf8"));
}

function parseRoots(source) {
  const start = source.indexOf(START);
  const end = source.indexOf(END);
  assert.ok(start >= 0, `mms-structure-naming.mdc is missing the "${START}" marker`);
  assert.ok(end > start, `mms-structure-naming.mdc is missing the "${END}" marker after ${START}`);
  const block = source.slice(start + START.length, end);
  const roots = [...block.matchAll(/^- `([^`]+)`$/gm)].map((entry) => entry[1].replace(/\/+$/, ""));
  assert.ok(roots.length > 0, "the structure-roots block declares no roots");
  assert.equal(new Set(roots).size, roots.length, "the structure-roots block repeats a root");
  return roots.toSorted();
}

test("the structure rule and check:topology declare the same root set", () => {
  assert.deepEqual(declaredRoots(), [...PROJECT_ROOTS].toSorted());
});

test("every declared root exists on disk", () => {
  for (const root of declaredRoots()) {
    const dir = path.join(ROOT, root);
    assert.ok(fs.existsSync(dir), `declared root ${root}/ does not exist`);
    assert.ok(fs.statSync(dir).isDirectory(), `declared root ${root}/ is not a directory`);
  }
});

test("no declared root is a dot-directory (standards trees are not project roots)", () => {
  for (const root of declaredRoots()) {
    assert.ok(!root.startsWith("."), `structure-roots must not list the dot-directory ${root}`);
  }
});
